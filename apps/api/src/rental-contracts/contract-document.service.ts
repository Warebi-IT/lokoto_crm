import { randomUUID } from "node:crypto";
import {
	ActivityType,
	type Db,
	type Prisma,
	RentalContractStatus,
} from "@crm/db";
import { decryptIdentity } from "@crm/db/identity-crypto";
import { requireTenant } from "@crm/db/tenant";
import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { BusinessRuleError } from "../crm/business-rule";
import { limitHeavyWork } from "../crm/rate-limit";
import { InjectDatabase } from "../database/database.constants";
import {
	type AgencyParty,
	frenchDate,
	money,
	renderPdf,
} from "../documents/pdf";
import { AGENCY_PARTY_SELECT } from "../invoices/invoices.service";
import { CHARGE_SELECT, contractLines, linesTotal } from "../invoices/ledger";
import { assertAllowed } from "../permissions/actor";
import type { OpenedFile } from "../storage/private-files";
import {
	privateStorageEnabled,
	putPrivate,
	readPrivate,
} from "../storage/private-storage";
import type { SignContractInput } from "./rental-contracts.contracts";

const PLACE_LABEL = {
	AGENCY: "Agence",
	AIRPORT: "Aéroport AIBD",
	ADDRESS: "Adresse de livraison",
} as const;

const SIGNABLE: readonly RentalContractStatus[] = [
	RentalContractStatus.RESERVED,
	RentalContractStatus.ACTIVE,
	RentalContractStatus.LATE,
];

const DOCUMENT_SELECT = {
	...CHARGE_SELECT,
	pickupTime: true,
	returnTime: true,
	pickupPlace: true,
	returnPlace: true,
	flightNumber: true,
	deliveryAddress: true,
	depositAmount: true,
	signatureData: true,
	signedTerms: true,
	signedAt: true,
	contractDocumentPath: true,
	contact: {
		select: {
			firstName: true,
			lastName: true,
			phone: true,
			licenseNumber: true,
		},
	},
	vehicle: { select: { make: true, model: true, plateNumber: true } },
} as const;

type DocumentRow = Prisma.RentalContractGetPayload<{
	select: typeof DOCUMENT_SELECT;
}>;

interface ContractTerms {
	agency: AgencyParty;
	signerName: string | null;
	customer: string[];
	rental: string[];
	charges: string[][];
	totals: string[];
}

@Injectable()
export class ContractDocumentService {
	private readonly logger = new Logger(ContractDocumentService.name);

	constructor(@InjectDatabase() private readonly db: Db) {}

	async pdf(id: string) {
		await limitHeavyWork(this.db);
		const file = await this.file(id);

		return {
			fileName: file.fileName ?? "contrat.pdf",
			base64: file.bytes.toString("base64"),
		};
	}

	async sign(input: SignContractInput, userId: string) {
		assertAllowed("contract.checkOut");

		const contract = await this.find(input.id);

		if (!SIGNABLE.includes(contract.status)) {
			throw new BusinessRuleError(
				"TRANSITION_INTERDITE",
				"Un contrat se signe une fois confirmé et avant le retour.",
			);
		}

		const terms = await this.terms(contract, input.signerName);
		const signedAt = new Date();

		await this.db.$transaction(async (tx) => {
			const { count } = await tx.rentalContract.updateMany({
				where: { id: input.id, signedAt: null },
				data: {
					signatureData: input.signature,
					signedTerms: terms as unknown as Prisma.InputJsonValue,
					signedAt,
				},
			});

			if (count !== 1) {
				throw new BusinessRuleError(
					"TRANSITION_INTERDITE",
					"Ce contrat est déjà signé.",
				);
			}

			await tx.activity.create({
				data: {
					type: ActivityType.STAGE_CHANGE,
					subject: "Contrat signé par le client",
					body: input.signerName,
					occurredAt: signedAt,
					rentalContractId: input.id,
					contactId: contract.contactId,
					createdById: userId,
					meta: {},
				},
			});
		});

		await this.store(input.id);

		return { id: input.id };
	}

	async file(id: string): Promise<OpenedFile> {
		const contract = await this.find(id);
		const stored =
			contract.contractDocumentPath && privateStorageEnabled()
				? await readPrivate(contract.contractDocumentPath)
				: null;
		if (stored) {
			return { bytes: stored.bytes, fileName: this.fileName(contract) };
		}

		const terms = contract.signedTerms
			? (contract.signedTerms as unknown as ContractTerms)
			: await this.terms(contract, null);
		return {
			bytes: Buffer.from(await this.render(contract, terms)),
			fileName: this.fileName(contract),
		};
	}

	private fileName(contract: DocumentRow): string {
		return `contrat-${contract.vehicle.plateNumber}-${contract.startDate.toISOString().slice(0, 10)}.pdf`;
	}

	private async store(id: string): Promise<void> {
		if (!privateStorageEnabled()) return;

		try {
			const contract = await this.find(id);
			const contractDocumentPath = await putPrivate(
				`contracts/${requireTenant()}/${id}-${randomUUID()}.pdf`,
				Buffer.from(
					await this.render(
						contract,
						contract.signedTerms as unknown as ContractTerms,
					),
				),
				"application/pdf",
			);
			await this.db.rentalContract.update({
				where: { id },
				data: { contractDocumentPath },
			});
		} catch (error) {
			this.logger.error(
				{ message: "Failed to store the contract PDF", rentalContractId: id },
				error instanceof Error ? error.stack : undefined,
			);
		}
	}

	private async render(contract: DocumentRow, terms: ContractTerms) {
		return await renderPdf({
			title: "Contrat de location",
			subtitle: [`Établi le ${frenchDate(contract.signedAt ?? new Date())}`],
			agency: terms.agency,
			blocks: [
				{ title: "Client", lines: terms.customer },
				{ title: "Location", lines: terms.rental },
				{
					table: {
						headers: ["Désignation", "Qté", "Prix unitaire TTC", "Total TTC"],
						widths: [0.46, 0.08, 0.23, 0.23],
						rows: terms.charges,
					},
				},
				{ lines: terms.totals },
			],
			signature: contract.signatureData
				? {
						dataUrl: contract.signatureData,
						caption: `Signature du client${terms.signerName ? ` : ${terms.signerName}` : ""}, le ${frenchDate(contract.signedAt ?? new Date())}`,
					}
				: null,
		});
	}

	private async terms(
		contract: DocumentRow,
		signerName: string | null,
	): Promise<ContractTerms> {
		const agency = await this.db.organization.findUniqueOrThrow({
			where: { id: requireTenant() },
			select: AGENCY_PARTY_SELECT,
		});
		const lines = contractLines(contract);
		const amount = (value: { toNumber(): number }) =>
			money(value.toNumber(), contract.currency);
		const when = (date: Date, time: string | null) =>
			`${frenchDate(date)}${time ? ` à ${time}` : ""}`;

		return {
			agency,
			signerName,
			customer: [
				[contract.contact.firstName, contract.contact.lastName]
					.filter(Boolean)
					.join(" "),
				contract.contact.phone ?? "",
				contract.contact.licenseNumber
					? `Permis n° ${decryptIdentity(contract.contact.licenseNumber)}`
					: "",
			].filter(Boolean),
			rental: [
				`${contract.vehicle.make} ${contract.vehicle.model} · ${contract.vehicle.plateNumber}`,
				`Départ : ${when(contract.startDate, contract.pickupTime)}, ${PLACE_LABEL[contract.pickupPlace]}`,
				`Retour : ${when(contract.endDate, contract.returnTime)}, ${PLACE_LABEL[contract.returnPlace]}`,
				contract.flightNumber ? `Vol : ${contract.flightNumber}` : "",
				contract.deliveryAddress ? `Adresse : ${contract.deliveryAddress}` : "",
			].filter(Boolean),
			charges: lines.map((line) => [
				line.label,
				String(line.quantity),
				amount(line.unitPrice),
				amount(line.total),
			]),
			totals: [
				`Total TTC : ${amount(linesTotal(lines))}`,
				`Caution : ${money(contract.depositAmount.toNumber(), contract.depositCurrency)}`,
			],
		};
	}

	private async find(id: string): Promise<DocumentRow> {
		const contract = await this.db.rentalContract.findUnique({
			where: { id },
			select: DOCUMENT_SELECT,
		});

		if (!contract) {
			throw new NotFoundException(`Aucun contrat avec l’identifiant ${id}.`);
		}

		return contract;
	}
}
