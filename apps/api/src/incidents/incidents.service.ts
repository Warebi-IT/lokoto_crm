import { randomUUID } from "node:crypto";
import {
	type Db,
	InsuranceClaimStatus,
	type Prisma,
	Prisma as PrismaNamespace,
	ResponsibleParty,
} from "@crm/db";
import { requireTenant } from "@crm/db/tenant";
import {
	BadRequestException,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import { requireOwned, requireOwnedAnnotation } from "../crm/owned";
import { decimalFromCents, parseDate, toCents } from "../crm/values";
import { InjectDatabase } from "../database/database.constants";
import {
	assertNotInvoiced,
	remainingDeposit,
	settleFromIncidents,
} from "../invoices/ledger";
import { extensionFor } from "../storage/file-type";
import {
	acceptedFileType,
	incidentDocumentFileUrl,
	type OpenedFile,
} from "../storage/private-files";
import {
	privateStorageEnabled,
	putPrivate,
	readLegacyPublic,
	readPrivate,
} from "../storage/private-storage";
import type {
	DamageAnnotationInput,
	IncidentCreateInput,
	IncidentDocumentMetaInput,
	IncidentUpdateInput,
} from "./incidents.contracts";

const REPORTED_BY_SELECT = {
	id: true,
	name: true,
	email: true,
	image: true,
} as const;

const SELECT = {
	id: true,
	vehicleId: true,
	rentalContractId: true,
	type: true,
	reportedAt: true,
	reportedBy: { select: REPORTED_BY_SELECT },
	description: true,
	damageAreas: true,
	damageAnnotations: {
		orderBy: { createdAt: "asc" },
	},
	responsibleParty: true,
	insuranceClaimNumber: true,
	insuranceStatus: true,
	depositOutcome: true,
	depositDeductedAmount: true,
	depositCurrency: true,
	estimatedCost: true,
	actualCost: true,
	currency: true,
	policeReportReference: true,
	photoUrls: true,
	documents: {
		orderBy: { createdAt: "desc" },
	},
	resolvedAt: true,
	notes: true,
	createdAt: true,
} as const;

@Injectable()
export class IncidentsService {
	private readonly logger = new Logger(IncidentsService.name);

	constructor(@InjectDatabase() private readonly db: Db) {}

	async listByVehicle(vehicleId: string) {
		const rows = await this.db.incident.findMany({
			where: { vehicleId },
			orderBy: { reportedAt: "desc" },
			select: SELECT,
		});
		return rows.map(serialize);
	}

	async listByContract(rentalContractId: string) {
		const rows = await this.db.incident.findMany({
			where: { rentalContractId },
			orderBy: { reportedAt: "desc" },
			select: SELECT,
		});
		return rows.map(serialize);
	}

	async create(input: IncidentCreateInput, reportedById: string) {
		let contractForIncident: {
			vehicleId: string;
			depositCurrency: string;
		} | null = null;
		let effectiveDeductedAmountCents: number | null | undefined =
			input.depositDeductedAmountCents;

		if (input.rentalContractId) {
			const contract = await this.db.rentalContract.findUnique({
				where: { id: input.rentalContractId },
				select: {
					vehicleId: true,
					depositCurrency: true,
				},
			});
			if (!contract) {
				throw new NotFoundException("Contrat introuvable.");
			}
			if (contract.vehicleId !== input.vehicleId) {
				throw new BadRequestException(
					"Le véhicule de l’incident doit être celui du contrat.",
				);
			}
			const remaining = await remainingDeposit(
				this.db,
				input.rentalContractId,
				contract.depositCurrency,
			);
			const deductedAmountCents =
				input.depositDeductedAmountCents ??
				(input.depositOutcome === "FULL" ? toCents(remaining) : null);
			if (input.depositOutcome !== "NONE" && deductedAmountCents === null) {
				throw new BadRequestException(
					"Indiquez le montant retenu sur la caution.",
				);
			}
			if (
				deductedAmountCents !== null &&
				deductedAmountCents !== undefined &&
				deductedAmountCents > (toCents(remaining) ?? 0)
			) {
				throw new BadRequestException(
					"La retenue ne peut pas dépasser la caution encaissée.",
				);
			}
			if (deductedAmountCents) {
				await assertNotInvoiced(this.db, input.rentalContractId);
			}
			if (
				input.depositCurrency &&
				input.depositCurrency !== contract.depositCurrency
			) {
				throw new BadRequestException(
					"La devise de la caution doit être celle du contrat.",
				);
			}
			contractForIncident = contract;
			effectiveDeductedAmountCents = deductedAmountCents;
		} else if (
			input.depositCurrency ||
			input.depositDeductedAmountCents !== undefined ||
			(input.depositOutcome && input.depositOutcome !== "NONE")
		) {
			throw new BadRequestException(
				"Une retenue sur caution doit être rattachée à un contrat.",
			);
		}

		await requireOwned(this.db, { vehicleId: input.vehicleId });

		try {
			const incident = await this.db.$transaction(async (tx) => {
				const created = await tx.incident.create({
					data: {
						vehicleId: input.vehicleId,
						rentalContractId: input.rentalContractId ?? null,
						type: input.type,
						reportedAt: parseDate(input.reportedAt) ?? new Date(),
						reportedById,
						description: input.description.trim(),
						damageAreas: input.damageAreas ?? [],
						damageAnnotations: input.damageAnnotations?.length
							? { create: input.damageAnnotations.map(toDamageAnnotationData) }
							: undefined,
						responsibleParty:
							input.responsibleParty ?? ResponsibleParty.UNKNOWN,
						insuranceClaimNumber: input.insuranceClaimNumber ?? null,
						insuranceStatus:
							input.insuranceStatus ?? InsuranceClaimStatus.NOT_FILED,
						depositOutcome: input.depositOutcome ?? "NONE",
						depositDeductedAmount: decimalFromCents(
							effectiveDeductedAmountCents,
						),
						depositCurrency:
							input.depositCurrency ??
							contractForIncident?.depositCurrency ??
							null,
						estimatedCost: decimalFromCents(input.estimatedCostCents),
						currency: input.currency ?? null,
						policeReportReference: input.policeReportReference ?? null,
						notes: input.notes ?? null,
					},
					select: { id: true, vehicleId: true, type: true },
				});

				if (contractForIncident && effectiveDeductedAmountCents) {
					await settleFromIncidents(tx, input.rentalContractId as string);
				}

				return created;
			});

			this.logger.log({
				message: "Incident reported",
				incidentId: incident.id,
				vehicleId: incident.vehicleId,
				type: incident.type,
			});

			return incident;
		} catch (error) {
			throw this.translate(error, input.vehicleId);
		}
	}

	async update(id: string, input: IncidentUpdateInput) {
		const current = await this.db.incident.findUnique({
			where: { id },
			select: { rentalContractId: true, depositDeductedAmount: true },
		});

		if (!current) {
			throw new NotFoundException(`Aucun incident avec l’identifiant ${id}.`);
		}

		const settles =
			current.rentalContractId !== null &&
			input.depositDeductedAmountCents !== undefined;

		if (settles && current.rentalContractId) {
			const contract = await this.db.rentalContract.findUniqueOrThrow({
				where: { id: current.rentalContractId },
				select: { depositCurrency: true },
			});
			const remaining = await remainingDeposit(
				this.db,
				current.rentalContractId,
				contract.depositCurrency,
				id,
			);

			if ((input.depositDeductedAmountCents ?? 0) > (toCents(remaining) ?? 0)) {
				throw new BadRequestException(
					"La retenue ne peut pas dépasser la caution encaissée.",
				);
			}
			await assertNotInvoiced(this.db, current.rentalContractId);
		}

		try {
			const updated = await this.db.incident.update({
				where: { id },
				data: {
					description: input.description,
					damageAreas: input.damageAreas,
					responsibleParty: input.responsibleParty,
					insuranceClaimNumber: input.insuranceClaimNumber,
					insuranceStatus: input.insuranceStatus,
					depositOutcome: input.depositOutcome,
					depositDeductedAmount:
						input.depositDeductedAmountCents === undefined
							? undefined
							: decimalFromCents(input.depositDeductedAmountCents),
					depositCurrency: input.depositCurrency,
					estimatedCost:
						input.estimatedCostCents === undefined
							? undefined
							: decimalFromCents(input.estimatedCostCents),
					actualCost:
						input.actualCostCents === undefined
							? undefined
							: decimalFromCents(input.actualCostCents),
					policeReportReference: input.policeReportReference,
					resolvedAt:
						input.resolvedAt === undefined
							? undefined
							: parseDate(input.resolvedAt),
					notes: input.notes,
				},
				select: { id: true },
			});

			if (settles && current.rentalContractId) {
				await settleFromIncidents(this.db, current.rentalContractId);
			}

			return updated;
		} catch (error) {
			throw this.translate(error, id);
		}
	}

	async delete(id: string): Promise<{ id: string }> {
		const current = await this.db.incident.findUnique({
			where: { id },
			select: { rentalContractId: true, depositDeductedAmount: true },
		});
		const contractId = current?.depositDeductedAmount
			? current.rentalContractId
			: null;

		if (contractId) await assertNotInvoiced(this.db, contractId);

		try {
			await this.db.incident.delete({ where: { id } });
		} catch (error) {
			throw this.translate(error, id);
		}

		if (contractId) await settleFromIncidents(this.db, contractId);

		return { id };
	}

	async createDamageAnnotation(
		input: DamageAnnotationInput & { incidentId: string },
	) {
		await requireOwned(this.db, { incidentId: input.incidentId });

		try {
			return await this.db.incidentDamageAnnotation.create({
				data: {
					incidentId: input.incidentId,
					...toDamageAnnotationData(input),
				},
				select: { id: true },
			});
		} catch (error) {
			throw this.translate(error, input.incidentId);
		}
	}

	async updateDamageAnnotation(id: string, input: DamageAnnotationInput) {
		await requireOwnedAnnotation(this.db, id);

		try {
			return await this.db.incidentDamageAnnotation.update({
				where: { id },
				data: toDamageAnnotationData(input),
				select: { id: true },
			});
		} catch (error) {
			throw this.translate(error, id);
		}
	}

	async deleteDamageAnnotation(id: string): Promise<{ id: string }> {
		await requireOwnedAnnotation(this.db, id);

		try {
			await this.db.incidentDamageAnnotation.delete({ where: { id } });
		} catch (error) {
			throw this.translate(error, id);
		}
		return { id };
	}

	async uploadDocument(
		incidentId: string,
		file: {
			buffer: Buffer;
			mimetype: string;
			originalname: string;
		},
		input: IncidentDocumentMetaInput,
	) {
		const incident = await this.db.incident.findUnique({
			where: { id: incidentId },
			select: { vehicleId: true, reportedAt: true },
		});
		if (!incident) throw new NotFoundException("Incident introuvable.");
		const contentType = acceptedFileType(file.buffer);
		if (!privateStorageEnabled())
			return { stored: false as const, reason: "storage_unavailable" };

		const day = incident.reportedAt.toISOString().slice(0, 10);
		const storagePath = await putPrivate(
			`incidents/${requireTenant()}/${incident.vehicleId}/${day}/${incidentId}/${randomUUID()}.${extensionFor(contentType)}`,
			file.buffer,
			contentType,
		);

		const created = await this.db.incidentDocument.create({
			data: {
				incidentId,
				type: input.type,
				storagePath,
				fileName: file.originalname.slice(0, 200),
				contentType,
				amount: decimalFromCents(input.amountCents),
				currency: input.currency ?? null,
				insuranceReimbursedAmount: decimalFromCents(
					input.insuranceReimbursedAmountCents,
				),
			},
			select: { id: true, type: true },
		});

		return {
			stored: true as const,
			document: { ...created, fileUrl: incidentDocumentFileUrl(created.id) },
		};
	}

	async openDocument(documentId: string): Promise<OpenedFile> {
		const document = await this.db.incidentDocument.findUnique({
			where: { id: documentId },
			select: {
				incidentId: true,
				url: true,
				storagePath: true,
				fileName: true,
			},
		});
		const owner = document
			? await this.db.incident.findUnique({
					where: { id: document.incidentId },
					select: { id: true },
				})
			: null;
		if (!document || !owner) {
			throw new NotFoundException("Document introuvable.");
		}

		const stored = document.storagePath
			? await readPrivate(document.storagePath)
			: await readLegacyPublic(document.url);
		if (!stored) throw new NotFoundException("Document introuvable.");

		return { bytes: stored.bytes, fileName: document.fileName };
	}

	private translate(error: unknown, id: string): unknown {
		if (
			error instanceof PrismaNamespace.PrismaClientKnownRequestError &&
			error.code === "P2025"
		) {
			return new NotFoundException(`Aucun incident avec l’identifiant ${id}.`);
		}
		return error;
	}
}

function toDamageAnnotationData(input: DamageAnnotationInput) {
	return {
		view: input.view,
		type: input.type,
		severity: input.severity,
		x: input.x,
		y: input.y,
		points: input.points ?? [],
		description: input.description ?? null,
	};
}

type IncidentRow = Prisma.IncidentGetPayload<{ select: typeof SELECT }>;

function serialize({
	estimatedCost,
	actualCost,
	depositDeductedAmount,
	documents,
	reportedAt,
	resolvedAt,
	createdAt,
	...rest
}: IncidentRow) {
	return {
		...rest,
		documents: documents.map(
			({
				amount,
				insuranceReimbursedAmount,
				url: _url,
				storagePath: _storagePath,
				...document
			}) => ({
				...document,
				fileUrl: incidentDocumentFileUrl(document.id),
				createdAt: document.createdAt.toISOString(),
				amountCents: toCents(amount),
				insuranceReimbursedAmountCents: toCents(insuranceReimbursedAmount),
			}),
		),
		depositDeductedAmountCents: toCents(depositDeductedAmount),
		estimatedCostCents: toCents(estimatedCost),
		actualCostCents: toCents(actualCost),
		reportedAt: reportedAt.toISOString(),
		resolvedAt: resolvedAt?.toISOString() ?? null,
		createdAt: createdAt.toISOString(),
	};
}
