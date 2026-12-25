import { randomUUID } from "node:crypto";
import {
	AuditAction,
	ClientStatus,
	ClientVerification,
	type ContactBriefSections,
	ContactDocumentType,
	ContactGender,
	type Db,
	type FactEvidence,
	FactStatus,
	type Prisma,
	Prisma as PrismaNamespace,
	type RecordSource,
	RentalContractStatus,
} from "@crm/db";
import { blobEnabled } from "@crm/db/blob";
import {
	decryptIdentity,
	encryptIdentity,
	maskIdentity,
} from "@crm/db/identity-crypto";
import { normalizePhone } from "@crm/db/phone";
import { withDeleted } from "@crm/db/soft-delete";
import { requireTenant } from "@crm/db/tenant";
import {
	BadRequestException,
	ConflictException,
	Injectable,
	Logger,
	NotFoundException,
	ServiceUnavailableException,
} from "@nestjs/common";
import { AgentQueueService } from "../agent/agent-queue.service";
import { AgentTriggerService } from "../agent/agent-trigger.service";
import { recordAudit } from "../audit/audit-log";
import {
	ActivityStampService,
	type StampTargets,
} from "../crm/activity-stamp.service";
import { type BulkResult, runBulk } from "../crm/bulk";
import { requireOwned } from "../crm/owned";
import { assertNoOpenRental, hasHistory } from "../crm/record-removal";
import { blankToNull, normalizeEmail, toCents } from "../crm/values";
import { InjectDatabase } from "../database/database.constants";
import { FieldsService } from "../fields/fields.service";
import { assertAllowed } from "../permissions/actor";
import { extensionFor } from "../storage/file-type";
import {
	acceptedFileType,
	contactDocumentFileUrl,
	type OpenedFile,
} from "../storage/private-files";
import {
	deletePrivate,
	privateStorageEnabled,
	putPrivate,
	readLegacyPublic,
	readPrivate,
} from "../storage/private-storage";
import {
	countsByKey,
	FACET_ALL,
	type ListResult,
	paginate,
	resolveOrderBy,
} from "../trpc/list-input";
import { clientPlace, compareClients, ORDER_STATUSES } from "./client-order";
import type {
	ContactCreateInput,
	ContactDocumentUploadInput,
	ContactListInput,
	ContactSuspendInput,
	ContactUpdateInput,
	ContactVerifyInput,
	FactDecisionInput,
} from "./contacts.contracts";
import { licenseCovers } from "./eligibility";

const RENTAL_CONTRACT_SELECT = {
	id: true,
	status: true,
	startDate: true,
	endDate: true,
	pickupTime: true,
	returnTime: true,
	totalAmount: true,
	currency: true,
	vehicle: {
		select: {
			id: true,
			plateNumber: true,
			make: true,
			model: true,
			type: true,
			marketCategory: true,
			color: true,
			photoUrls: true,
		},
	},
} as const;

type ContactRentalContractRow = Prisma.RentalContractGetPayload<{
	select: typeof RENTAL_CONTRACT_SELECT;
}>;

function serializeRentalContract(contract: ContactRentalContractRow) {
	const { totalAmount, startDate, endDate, ...rest } = contract;

	return {
		...rest,
		totalAmountCents: toCents(totalAmount),
		startDate: startDate.toISOString(),
		endDate: endDate.toISOString(),
	};
}

const IDENTITY_DOCUMENTS: ContactDocumentType[] = [
	ContactDocumentType.DRIVERS_LICENSE,
	ContactDocumentType.ID_CARD,
];

const SITUATION_STATUSES = [
	RentalContractStatus.LATE,
	RentalContractStatus.ACTIVE,
	RentalContractStatus.DRAFT,
	RentalContractStatus.RESERVED,
	RentalContractStatus.COMPLETED,
] as const;

function situationRank(contract: { status: RentalContractStatus }) {
	return SITUATION_STATUSES.indexOf(
		contract.status as (typeof SITUATION_STATUSES)[number],
	);
}

const IDENTITY_FIELDS = [
	"identityDocumentType",
	"identityDocumentNumber",
	"licenseNumber",
	"licenseExpiresAt",
] as const;

const UNVERIFIED = {
	verification: ClientVerification.UNVERIFIED,
	verificationNote: null,
};

function isoDay(date: Date | null): string | null {
	return date ? date.toISOString().slice(0, 10) : null;
}

const FACT_COLUMNS: Record<string, string | undefined> = {
	title: "title",
	linkedinUrl: "linkedinUrl",
	twitterUrl: "twitterUrl",
	githubUrl: "githubUrl",
};

export type ContactRow = {
	id: string;
	firstName: string;
	lastName: string | null;
	gender: ContactGender;
	email: string | null;
	phone: string | null;
	title: string | null;
	imageUrl: string | null;
	documentTypes: string[];
	verification: ClientVerification;
	status: ClientStatus;
	lastActivityAt: string | null;
	createdAt: string;
	fields: Record<string, string | number | boolean | null>;
};

const SORTABLE: Record<
	string,
	(dir: Prisma.SortOrder) => Prisma.ContactOrderByWithRelationInput[]
> = {
	name: (dir) => [{ lastName: dir }, { firstName: dir }],
	email: (dir) => [{ email: dir }],
	title: (dir) => [{ title: dir }, { lastName: "asc" }],
	createdAt: (dir) => [{ createdAt: dir }],
	lastActivity: (dir) => [{ lastActivityAt: { sort: dir, nulls: "last" } }],
};

@Injectable()
export class ContactsService {
	private readonly logger = new Logger(ContactsService.name);

	constructor(
		@InjectDatabase() private readonly db: Db,
		private readonly agent: AgentTriggerService,
		private readonly queue: AgentQueueService,
		private readonly stamp: ActivityStampService,
		private readonly fields: FieldsService,
	) {}

	async options(q: string) {
		return await this.db.contact.findMany({
			where: this.searchFilter(q),
			select: {
				id: true,
				firstName: true,
				lastName: true,
				gender: true,
				email: true,
				imageUrl: true,
				status: true,
				verification: true,
			},
			orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
			take: 100,
		});
	}

	private async idsBySituation(
		where: Prisma.ContactWhereInput,
		skip: number,
		take: number,
	): Promise<string[]> {
		const now = new Date();
		const contacts = await this.db.contact.findMany({
			where,
			select: {
				id: true,
				firstName: true,
				lastName: true,
				rentalContracts: {
					where: { status: { in: [...ORDER_STATUSES] } },
					select: {
						status: true,
						startDate: true,
						endDate: true,
						createdAt: true,
					},
				},
			},
		});

		return contacts
			.map((contact) => ({
				id: contact.id,
				name: [contact.lastName, contact.firstName].filter(Boolean).join(" "),
				place: clientPlace(contact.rentalContracts, now),
			}))
			.sort(compareClients)
			.slice(skip, skip + take)
			.map((contact) => contact.id);
	}

	async list(input: ContactListInput): Promise<ListResult<ContactRow>> {
		const where = this.buildWhere(input);
		const { skip, take } = paginate(input);
		const bySituation = input.sort === "situation";
		const pageIds = bySituation
			? await this.idsBySituation(where, skip, take)
			: null;

		const [found, total, facetCounts] = await Promise.all([
			this.db.contact.findMany({
				where: pageIds ? { id: { in: pageIds } } : where,
				...(pageIds
					? {}
					: {
							skip,
							take,
							orderBy: resolveOrderBy(input, SORTABLE, [
								{ createdAt: "desc" as const },
							]),
						}),
				select: {
					id: true,
					firstName: true,
					lastName: true,
					gender: true,
					email: true,
					phone: true,
					title: true,
					imageUrl: true,
					documents: { select: { type: true } },
					verification: true,
					status: true,
					source: true,
					lastActivityAt: true,
					createdAt: true,
				},
			}),
			this.db.contact.count({ where }),
			this.facetCounts(input),
		]);

		const rows = pageIds
			? pageIds.flatMap((id) => found.filter((row) => row.id === id))
			: found;

		const tableFields = await this.fields.tableValuesFor(
			"CONTACT",
			rows.map((row) => row.id),
		);

		return {
			rows: rows.map(({ documents, ...row }) => ({
				...row,
				documentTypes: [...new Set(documents.map((document) => document.type))],
				lastActivityAt: row.lastActivityAt?.toISOString() ?? null,
				createdAt: row.createdAt.toISOString(),
				fields: tableFields.get(row.id) ?? {},
			})),
			total,
			facetCounts,
		};
	}

	async situations(contactIds: string[]) {
		if (contactIds.length === 0) return [];

		const contracts = await this.db.rentalContract.findMany({
			where: {
				contactId: { in: contactIds },
				status: { in: [...SITUATION_STATUSES] },
			},
			orderBy: { startDate: "asc" },
			select: {
				contactId: true,
				status: true,
				startDate: true,
				endDate: true,
				pickupTime: true,
				returnTime: true,
			},
		});

		const chosen = new Map<string, (typeof contracts)[number]>();
		for (const contract of contracts) {
			const current = chosen.get(contract.contactId);
			if (!current || situationRank(contract) < situationRank(current)) {
				chosen.set(contract.contactId, contract);
			} else if (
				contract.status === RentalContractStatus.COMPLETED &&
				current.status === RentalContractStatus.COMPLETED
			) {
				chosen.set(contract.contactId, contract);
			}
		}

		return [...chosen.values()].map((contract) => ({
			...contract,
			startDate: contract.startDate.toISOString(),
			endDate: contract.endDate.toISOString(),
		}));
	}

	async byId(id: string) {
		const contact = await this.db.contact.findUnique({
			where: { id },
			select: {
				id: true,
				firstName: true,
				lastName: true,
				gender: true,
				email: true,
				phone: true,
				phoneNormalized: true,
				identityDocumentType: true,
				identityDocumentNumber: true,
				licenseNumber: true,
				licenseExpiresAt: true,
				verification: true,
				verificationNote: true,
				noShowCount: true,
				status: true,
				suspensionReason: true,
				anonymizedAt: true,
				title: true,
				linkedinUrl: true,
				twitterUrl: true,
				githubUrl: true,
				imageUrl: true,
				enrichmentStatus: true,
				enrichmentError: true,
				createdAt: true,
				brief: {
					select: {
						narrative: true,
						sections: true,
						score: true,
						sourceUrl: true,
						refreshedAt: true,
					},
				},
				facts: {
					where: { status: { in: [FactStatus.APPLIED, FactStatus.PROPOSED] } },
					orderBy: { observedAt: "desc" },
					select: {
						id: true,
						field: true,
						value: true,
						score: true,
						band: true,
						evidence: true,
						method: true,
						sourceUrl: true,
						status: true,
						observedAt: true,
					},
				},
				rentalContracts: {
					orderBy: { startDate: "desc" },
					select: RENTAL_CONTRACT_SELECT,
				},
				driverOn: {
					select: { role: true, contract: { select: RENTAL_CONTRACT_SELECT } },
				},
				documents: {
					orderBy: { createdAt: "desc" },
					select: {
						id: true,
						type: true,
						fileName: true,
						contentType: true,
						createdAt: true,
					},
				},
			},
		});

		if (!contact) {
			throw new NotFoundException(`Aucun client avec l’identifiant ${id}.`);
		}

		const relationship = await this.relationship(id);

		const {
			rentalContracts,
			driverOn,
			createdAt,
			brief,
			facts,
			documents,
			licenseExpiresAt,
			phoneNormalized,
			identityDocumentNumber,
			licenseNumber,
			...rest
		} = contact;

		const asPrimary = rentalContracts.map((contract) => ({
			...serializeRentalContract(contract),
			role: "PRIMARY" as const,
		}));

		const primaryIds = new Set(rentalContracts.map((contract) => contract.id));
		const asDriver = driverOn
			.filter(({ contract }) => !primaryIds.has(contract.id))
			.map(({ role, contract }) => ({
				...serializeRentalContract(contract),
				role,
			}));

		const sharedPhoneWith =
			phoneNormalized === null && contact.phone
				? await this.byPhone(contact.phone)
				: null;

		return {
			...rest,
			anonymizedAt: rest.anonymizedAt?.toISOString() ?? null,
			identityDocumentNumber: maskIdentity(
				decryptIdentity(identityDocumentNumber),
			),
			licenseNumber: maskIdentity(decryptIdentity(licenseNumber)),
			licenseExpiresAt: isoDay(licenseExpiresAt),
			sharedPhoneWith: sharedPhoneWith?.id === id ? null : sharedPhoneWith,
			fields: await this.fields.valuesFor("CONTACT", id),
			queued: await this.queue.isQueued({ contactId: id }),
			createdAt: createdAt.toISOString(),
			brief: brief
				? {
						...brief,
						sections: brief.sections as ContactBriefSections,
						refreshedAt: brief.refreshedAt.toISOString(),
					}
				: null,
			facts: facts.map((fact) => ({
				...fact,
				evidence: fact.evidence as FactEvidence[],
				observedAt: fact.observedAt.toISOString(),
			})),
			documents: documents.map((document) => this.serializeDocument(document)),
			relationship,
			rentalContracts: [...asPrimary, ...asDriver].sort((a, b) =>
				b.startDate.localeCompare(a.startDate),
			),
		};
	}

	async byPhone(phone: string) {
		const phoneNormalized = normalizePhone(phone);
		if (!phoneNormalized) return null;

		return await this.db.contact.findFirst({
			where: { phoneNormalized },
			select: { id: true, firstName: true, lastName: true },
		});
	}

	async verify(input: ContactVerifyInput) {
		assertAllowed("client.verify");

		const contact = await this.db.contact.findUnique({
			where: { id: input.id },
			select: {
				identityDocumentType: true,
				identityDocumentNumber: true,
				licenseNumber: true,
				licenseExpiresAt: true,
				documents: { select: { type: true } },
			},
		});

		if (!contact) {
			throw new NotFoundException(
				`Aucun client avec l’identifiant ${input.id}.`,
			);
		}

		const note = input.note?.trim() || null;

		if (input.decision === ClientVerification.REJECTED) {
			if (!note) {
				throw new BadRequestException(
					"Indiquez pourquoi la fiche est refusée.",
				);
			}
		} else {
			this.assertComplete(contact);
		}

		return await this.db.contact.update({
			where: { id: input.id },
			data: { verification: input.decision, verificationNote: note },
			select: { id: true, verification: true },
		});
	}

	async suspend(input: ContactSuspendInput) {
		assertAllowed("client.blacklist");

		return await this.setStatus(input.id, ClientStatus.SUSPENDED, input.reason);
	}

	async revealIdentity(id: string) {
		assertAllowed("audit.view");

		const contact = await this.db.contact.findUnique({
			where: { id },
			select: {
				firstName: true,
				lastName: true,
				identityDocumentNumber: true,
				licenseNumber: true,
			},
		});

		if (!contact) {
			throw new NotFoundException(`Aucun client avec l’identifiant ${id}.`);
		}

		await recordAudit(this.db, {
			action: AuditAction.IDENTITY_REVEALED,
			entityType: "contact",
			entityId: id,
			entityLabel: [contact.firstName, contact.lastName]
				.filter(Boolean)
				.join(" "),
		});

		return {
			identityDocumentNumber: decryptIdentity(contact.identityDocumentNumber),
			licenseNumber: decryptIdentity(contact.licenseNumber),
		};
	}

	async liftSuspension(id: string) {
		assertAllowed("client.blacklist");

		const before = await this.db.contact.findUnique({
			where: { id },
			select: {
				status: true,
				suspensionReason: true,
				firstName: true,
				lastName: true,
			},
		});
		if (!before) {
			throw new NotFoundException(`Aucun client avec l’identifiant ${id}.`);
		}

		return await this.db.$transaction(async (tx) => {
			const lifted = await tx.contact.update({
				where: { id },
				data: { status: ClientStatus.ACTIVE, suspensionReason: null },
				select: { id: true, status: true },
			});

			if (before.status !== ClientStatus.ACTIVE) {
				await recordAudit(tx, {
					action: AuditAction.SUSPENSION_LIFTED,
					entityType: "contact",
					entityId: id,
					entityLabel: [before.firstName, before.lastName]
						.filter(Boolean)
						.join(" "),
					before: {
						status: before.status,
						suspensionReason: before.suspensionReason,
					},
					after: { status: ClientStatus.ACTIVE },
				});
			}

			return lifted;
		});
	}

	private async setStatus(
		id: string,
		status: ClientStatus,
		suspensionReason: string | null,
	) {
		try {
			return await this.db.contact.update({
				where: { id },
				data: { status, suspensionReason },
				select: { id: true, status: true },
			});
		} catch (error) {
			throw this.translate(error, id);
		}
	}

	private assertComplete(contact: {
		identityDocumentType: string | null;
		identityDocumentNumber: string | null;
		licenseNumber: string | null;
		licenseExpiresAt: Date | null;
		documents: { type: ContactDocumentType }[];
	}): void {
		if (
			!contact.identityDocumentType ||
			!contact.identityDocumentNumber ||
			!contact.licenseNumber ||
			!contact.licenseExpiresAt
		) {
			throw new BadRequestException(
				"Renseignez la pièce d’identité, le numéro de permis et sa date d’expiration avant de vérifier la fiche.",
			);
		}

		if (!licenseCovers(contact.licenseExpiresAt, new Date())) {
			throw new BadRequestException("Ce permis a expiré.");
		}

		const present = new Set(contact.documents.map((document) => document.type));

		if (
			privateStorageEnabled() &&
			IDENTITY_DOCUMENTS.some((type) => !present.has(type))
		) {
			throw new BadRequestException(
				"Joignez les photos du permis et de la pièce d’identité avant de vérifier la fiche.",
			);
		}
	}

	private async assertPhoneFree(
		phoneNormalized: string | null,
		ownId?: string,
	): Promise<void> {
		if (!phoneNormalized) return;

		const existing = await withDeleted(() =>
			this.db.contact.findFirst({
				where: { phoneNormalized, ...(ownId ? { id: { not: ownId } } : {}) },
				select: { firstName: true, lastName: true, deletedAt: true },
			}),
		);

		if (existing) {
			throw new ConflictException(
				duplicateMessage("Ce numéro est déjà celui de", existing),
			);
		}
	}

	async create(input: ContactCreateInput) {
		const email = normalizeEmail(input.email ?? "");

		if (email) {
			const existing = await withDeleted(() =>
				this.db.contact.findFirst({
					where: { email: { equals: email, mode: "insensitive" } },
					select: { firstName: true, lastName: true, deletedAt: true },
				}),
			);
			if (existing) {
				throw new ConflictException(
					duplicateMessage("Cette adresse e-mail est déjà celle de", existing),
				);
			}
		}

		const phoneNormalized = normalizePhone(input.phone);
		await this.assertPhoneFree(phoneNormalized);

		const contact = await this.db.$transaction(async (tx) => {
			await this.allowAgain(tx, email);

			return await tx.contact.create({
				data: {
					firstName: input.firstName.trim(),
					lastName: blankToNull(input.lastName ?? ""),
					gender: input.gender ?? ContactGender.H,
					email,
					phone: blankToNull(input.phone ?? ""),
					phoneNormalized,
					title: blankToNull(input.title ?? ""),
				},
				select: { id: true, firstName: true, lastName: true, gender: true },
			});
		});

		this.logger.log({ message: "Contact created", contactId: contact.id });

		await this.agent.contactCreated(
			contact.id,
			"Added by a rep, with nothing on the record yet",
		);

		return contact;
	}

	async delete(id: string): Promise<{ id: string; name: string }> {
		assertAllowed("client.delete");

		let deleted: {
			targets: StampTargets | null;
			name: string;
			suppressed: boolean;
		};

		try {
			deleted = await this.db.$transaction(async (tx) => {
				const found = await tx.contact.findUnique({
					where: { id },
					select: {
						firstName: true,
						lastName: true,
						_count: { select: { rentalContracts: true, driverOn: true } },
					},
				});

				if (!found) {
					throw new NotFoundException(`Aucun client avec l’identifiant ${id}.`);
				}

				await assertNoOpenRental(
					tx,
					{ contactId: id },
					"Ce client a une location en cours ou à venir : annulez-la ou clôturez-la avant de le supprimer.",
				);

				const label = [found.firstName, found.lastName]
					.filter(Boolean)
					.join(" ");

				if (hasHistory(found._count)) {
					await tx.contact.update({
						where: { id },
						data: { deletedAt: new Date() },
					});
					await recordAudit(tx, {
						action: AuditAction.RECORD_DELETED,
						entityType: "contact",
						entityId: id,
						entityLabel: label,
						after: { archived: true },
					});
					return { targets: null, name: label, suppressed: false };
				}

				await recordAudit(tx, {
					action: AuditAction.RECORD_DELETED,
					entityType: "contact",
					entityId: id,
					entityLabel: label,
					after: { archived: false },
				});

				const targets = await this.stamp.targetsOf({ contactId: id }, tx);

				await tx.agentTask.deleteMany({ where: { contactId: id } });
				await tx.agentEvent.deleteMany({ where: { contactId: id } });

				const contact = await tx.contact.delete({
					where: { id },
					select: { firstName: true, lastName: true, email: true },
				});

				const name = [contact.firstName, contact.lastName]
					.filter(Boolean)
					.join(" ");
				const suppress = normalizeEmail(contact.email ?? "");

				if (suppress) {
					await tx.suppressedContact.upsert({
						where: {
							organizationId_email: {
								organizationId: requireTenant(),
								email: suppress,
							},
						},
						create: {
							email: suppress,
							reason: `Deleted from the CRM (${name})`,
						},
						update: {},
					});
				}

				return { targets, name, suppressed: suppress !== null };
			});
		} catch (error) {
			throw this.translate(error, id);
		}

		if (deleted.targets) {
			await this.stamp.recomputeAfterDelete(deleted.targets, {
				contactId: id,
			});
		}

		this.logger.log({
			message: "Contact deleted",
			contactId: id,
			suppressed: deleted.suppressed,
		});

		return { id, name: deleted.name };
	}

	async update(id: string, input: ContactUpdateInput) {
		const data: Prisma.ContactUpdateInput = {};

		if (input.firstName !== undefined) data.firstName = input.firstName.trim();
		if (input.lastName !== undefined)
			data.lastName = blankToNull(input.lastName);
		if (input.gender !== undefined) data.gender = input.gender;
		if (input.email !== undefined) data.email = normalizeEmail(input.email);
		if (input.phone !== undefined) {
			const phoneNormalized = normalizePhone(input.phone);
			await this.assertPhoneFree(phoneNormalized, id);
			data.phone = blankToNull(input.phone);
			data.phoneNormalized = phoneNormalized;
		}
		if (input.identityDocumentType !== undefined) {
			data.identityDocumentType = input.identityDocumentType;
		}
		if (input.identityDocumentNumber !== undefined) {
			data.identityDocumentNumber = blankToNull(
				input.identityDocumentNumber ?? "",
			);
		}
		if (input.licenseNumber !== undefined) {
			data.licenseNumber = blankToNull(input.licenseNumber ?? "");
		}
		if (input.licenseExpiresAt !== undefined) {
			data.licenseExpiresAt = input.licenseExpiresAt
				? new Date(input.licenseExpiresAt)
				: null;
		}
		if (input.title !== undefined) data.title = blankToNull(input.title);
		if (input.linkedinUrl !== undefined) {
			data.linkedinUrl = blankToNull(input.linkedinUrl);
		}
		if (input.twitterUrl !== undefined) {
			data.twitterUrl = blankToNull(input.twitterUrl);
		}
		if (input.githubUrl !== undefined) {
			data.githubUrl = blankToNull(input.githubUrl);
		}
		try {
			return await this.db.$transaction(async (tx) => {
				if (input.fields) {
					await this.fields.applyValues(tx, "CONTACT", id, input.fields);
				}

				if (IDENTITY_FIELDS.some((field) => data[field] !== undefined)) {
					const before = await tx.contact.findUnique({
						where: { id },
						select: {
							identityDocumentType: true,
							identityDocumentNumber: true,
							licenseNumber: true,
							licenseExpiresAt: true,
						},
					});
					const changed = IDENTITY_FIELDS.some(
						(field) =>
							data[field] !== undefined &&
							String(data[field]) !==
								String(
									field === "identityDocumentNumber" ||
										field === "licenseNumber"
										? decryptIdentity(before?.[field] ?? null)
										: before?.[field],
								),
					);
					if (changed) Object.assign(data, UNVERIFIED);
				}

				if (typeof data.identityDocumentNumber === "string") {
					data.identityDocumentNumber = encryptIdentity(
						data.identityDocumentNumber,
					);
				}
				if (typeof data.licenseNumber === "string") {
					data.licenseNumber = encryptIdentity(data.licenseNumber);
				}

				const updated = await tx.contact.update({
					where: { id },
					data,
					select: { id: true, firstName: true, lastName: true, gender: true },
				});

				if (typeof data.email === "string") {
					await this.allowAgain(tx, data.email);
				}

				return updated;
			});
		} catch (error) {
			throw this.translate(error, id);
		}
	}

	async bulkEnrich(ids: string[]): Promise<BulkResult> {
		return runBulk(ids, (id) => this.enrich(id));
	}

	async bulkDelete(ids: string[]): Promise<BulkResult> {
		assertAllowed("client.delete");

		return runBulk(ids, (id) => this.delete(id));
	}

	private async allowAgain(
		tx: Prisma.TransactionClient,
		email: string | null,
	): Promise<void> {
		if (!email) return;
		await tx.suppressedContact.deleteMany({
			where: { email: { equals: email, mode: "insensitive" } },
		});
	}

	private async relationship(contactId: string) {
		const now = new Date();

		const [threads, lastReply, meetings, nextMeeting] = await Promise.all([
			this.db.emailThread.aggregate({
				where: { contactId },
				_sum: { messageCount: true },
				_count: { _all: true },
			}),
			this.db.emailMessage.findFirst({
				where: { thread: { contactId }, direction: "INBOUND" },
				orderBy: { sentAt: "desc" },
				select: { sentAt: true },
			}),
			this.db.calendarEvent.count({
				where: {
					OR: [{ contactId }, { attendees: { some: { contactId } } }],
				},
			}),
			this.db.calendarEvent.findFirst({
				where: {
					startsAt: { gt: now },
					OR: [{ contactId }, { attendees: { some: { contactId } } }],
				},
				orderBy: { startsAt: "asc" },
				select: { title: true, startsAt: true },
			}),
		]);

		return {
			emails: threads._sum.messageCount ?? 0,
			threads: threads._count._all,
			lastReplyAt: lastReply?.sentAt.toISOString() ?? null,
			meetings,
			nextMeeting: nextMeeting
				? {
						title: nextMeeting.title,
						startsAt: nextMeeting.startsAt.toISOString(),
					}
				: null,
		};
	}

	async enrich(id: string): Promise<{ id: string; queued: true }> {
		const contact = await this.db.contact.findUnique({
			where: { id },
			select: { id: true, imageUrl: true, linkedinUrl: true },
		});

		if (!contact) {
			throw new NotFoundException(`Aucun client avec l’identifiant ${id}.`);
		}

		await this.db.contact.update({
			where: { id },
			data: { enrichmentStatus: "PENDING", enrichmentError: null },
		});

		await this.agent.contactCreated(
			id,
			contact.linkedinUrl && !contact.imageUrl
				? "A rep asked for a fresh look — they have a LinkedIn profile on file but no picture"
				: "A rep asked for a fresh look",
		);

		return { id, queued: true };
	}

	async decideFact(
		input: FactDecisionInput,
		userId: string,
	): Promise<{ contactId: string; field: string; applied: boolean }> {
		const fact = await this.db.contactFact.findUnique({
			where: { id: input.factId },
			select: {
				id: true,
				contactId: true,
				field: true,
				value: true,
				status: true,
			},
		});

		if (!fact) {
			throw new NotFoundException(`No fact with id ${input.factId}.`);
		}

		await requireOwned(this.db, { contactId: fact.contactId });

		if (fact.status !== FactStatus.PROPOSED) {
			throw new ConflictException("Cette suggestion a déjà été traitée.");
		}

		const accepted = input.decision === "accept";
		const column = FACT_COLUMNS[fact.field];

		await this.db.$transaction(async (tx) => {
			if (accepted) {
				await tx.contactFact.updateMany({
					where: {
						contactId: fact.contactId,
						field: fact.field,
						status: FactStatus.APPLIED,
					},
					data: { status: FactStatus.SUPERSEDED, supersededAt: new Date() },
				});
			}

			await tx.contactFact.update({
				where: { id: fact.id },
				data: {
					status: accepted ? FactStatus.APPLIED : FactStatus.DISMISSED,
					decidedById: userId,
					decidedAt: new Date(),
				},
			});

			if (accepted && column) {
				await tx.contact.update({
					where: { id: fact.contactId },
					data: { [column]: fact.value },
				});
			}

			if (accepted && fact.field === "name") {
				const [firstName, ...rest] = fact.value.trim().split(/\s+/);
				if (firstName) {
					await tx.contact.update({
						where: { id: fact.contactId },
						data: {
							firstName,
							lastName: rest.length > 0 ? rest.join(" ") : null,
						},
					});
				}
			}
		});

		this.logger.log({
			message: "Fact decided",
			factId: fact.id,
			contactId: fact.contactId,
			field: fact.field,
			decision: input.decision,
		});

		return { contactId: fact.contactId, field: fact.field, applied: accepted };
	}

	async uploadDocument(
		contactId: string,
		file: { buffer: Buffer; mimetype: string; originalname: string },
		input: ContactDocumentUploadInput,
	) {
		const contact = await this.db.contact.findUnique({
			where: { id: contactId },
			select: { id: true },
		});
		if (!contact)
			throw new NotFoundException(
				`Aucun client avec l’identifiant ${contactId}.`,
			);
		const contentType = acceptedFileType(file.buffer);
		if (!privateStorageEnabled())
			return { stored: false as const, reason: "storage_unavailable" };

		const storagePath = await putPrivate(
			`contacts/${requireTenant()}/${contactId}/${input.type.toLowerCase()}/${randomUUID()}.${extensionFor(contentType)}`,
			file.buffer,
			contentType,
		);

		const document = await this.db.contactDocument.create({
			data: {
				organizationId: requireTenant(),
				contactId,
				type: input.type,
				storagePath,
				fileName: file.originalname.slice(0, 200),
				contentType,
			},
		});

		await this.unverifyFor(contactId, document.type);

		this.logger.log({
			message: "Contact document uploaded",
			contactId,
			documentId: document.id,
			type: document.type,
		});

		return {
			stored: true as const,
			document: this.serializeDocument(document),
		};
	}

	async openDocument(documentId: string): Promise<OpenedFile> {
		const document = await this.db.contactDocument.findUnique({
			where: { id: documentId },
			select: { contactId: true, url: true, storagePath: true, fileName: true },
		});
		const owner = document
			? await this.db.contact.findUnique({
					where: { id: document.contactId },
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

	async deleteDocument(contactId: string, documentId: string) {
		await requireOwned(this.db, { contactId });

		const document = await this.db.contactDocument.findFirst({
			where: { id: documentId, contactId },
			select: { id: true, url: true, storagePath: true, type: true },
		});
		if (!document) {
			throw new NotFoundException(
				`Aucun document avec l’identifiant ${documentId}.`,
			);
		}

		const failures: string[] = [];

		if (document.storagePath) {
			try {
				if (!privateStorageEnabled()) throw new Error("PrivateStorageDisabled");
				await deletePrivate(document.storagePath);
			} catch (error) {
				failures.push("private");
				this.logger.warn({
					message: "Failed to delete private contact document",
					contactId,
					documentId,
					reason:
						error instanceof Error && error.message.endsWith("StorageDisabled")
							? error.message
							: error instanceof Error
								? error.name
								: "unknown",
				});
			}
		}

		if (document.url) {
			try {
				if (!blobEnabled()) throw new Error("PublicStorageDisabled");
				const { del } = await import("@vercel/blob");
				await del(document.url);
			} catch (error) {
				failures.push("public");
				this.logger.warn({
					message: "Failed to delete legacy public contact document",
					contactId,
					documentId,
					reason:
						error instanceof Error && error.message.endsWith("StorageDisabled")
							? error.message
							: error instanceof Error
								? error.name
								: "unknown",
				});
			}
		}

		if (failures.length > 0) {
			throw new ServiceUnavailableException(
				"Le fichier n’a pas pu être effacé du stockage. Le document est conservé : réessayez dans un instant.",
			);
		}

		await this.db.contactDocument.delete({ where: { id: documentId } });
		await this.unverifyFor(contactId, document.type);

		return { id: documentId };
	}

	private async unverifyFor(
		contactId: string,
		type: ContactDocumentType,
	): Promise<void> {
		if (!IDENTITY_DOCUMENTS.includes(type)) return;

		await this.db.contact.update({
			where: { id: contactId },
			data: UNVERIFIED,
		});
	}

	private serializeDocument(document: {
		id: string;
		type: ContactDocumentType;
		fileName: string | null;
		contentType: string | null;
		createdAt: Date;
	}) {
		return {
			id: document.id,
			type: document.type,
			fileName: document.fileName,
			contentType: document.contentType,
			fileUrl: contactDocumentFileUrl(document.id),
			createdAt: document.createdAt.toISOString(),
		};
	}

	async anonymize(id: string) {
		assertAllowed("client.delete");

		const removed = await this.db.$transaction(async (tx) => {
			const contact = await tx.contact.findUnique({
				where: { id },
				select: { firstName: true, lastName: true, anonymizedAt: true },
			});

			if (!contact) {
				throw new NotFoundException(`Aucun client avec l’identifiant ${id}.`);
			}

			if (contact.anonymizedAt) return [];

			await assertNoOpenRental(
				tx,
				{ contactId: id },
				"Ce client a une location en cours ou à venir : annulez-la ou clôturez-la avant de l’anonymiser.",
			);

			const documents = await tx.contactDocument.findMany({
				where: { contactId: id },
				select: { url: true, storagePath: true },
			});

			await tx.contactDocument.deleteMany({ where: { contactId: id } });
			await tx.contactFact.deleteMany({ where: { contactId: id } });
			await tx.contactBrief.deleteMany({ where: { contactId: id } });
			await tx.agentTask.deleteMany({ where: { contactId: id } });
			await tx.agentEvent.deleteMany({ where: { contactId: id } });

			await tx.contact.update({
				where: { id },
				data: {
					firstName: "Client anonymisé",
					lastName: null,
					email: null,
					phone: null,
					phoneNormalized: null,
					title: null,
					linkedinUrl: null,
					twitterUrl: null,
					githubUrl: null,
					imageUrl: null,
					identityDocumentType: null,
					identityDocumentNumber: null,
					licenseNumber: null,
					licenseExpiresAt: null,
					verificationNote: null,
					suspensionReason: null,
					clientAccountId: null,
					anonymizedAt: new Date(),
				},
			});

			await recordAudit(tx, {
				action: AuditAction.CLIENT_ANONYMIZED,
				entityType: "contact",
				entityId: id,
				entityLabel: "Client anonymisé",
				after: { documentsRemoved: documents.length },
			});

			return documents;
		});

		const privatePaths = removed.flatMap((document) =>
			document.storagePath ? [document.storagePath] : [],
		);
		const publicUrls = removed.flatMap((document) =>
			!document.storagePath && document.url ? [document.url] : [],
		);

		try {
			if (privatePaths.length > 0 && privateStorageEnabled()) {
				for (const path of privatePaths) await deletePrivate(path);
			}
			if (publicUrls.length > 0 && blobEnabled()) {
				const { del } = await import("@vercel/blob");
				await del(publicUrls);
			}
		} catch (error) {
			this.logger.warn({
				message: "Failed to delete anonymized contact documents",
				contactId: id,
				reason: error instanceof Error ? error.name : "unknown",
			});
		}

		this.logger.log({ message: "Contact anonymized", contactId: id });

		return { id };
	}

	private searchFilter(q: string): Prisma.ContactWhereInput {
		const term = q.trim();
		if (!term) return {};

		return {
			OR: [
				{ firstName: { contains: term, mode: "insensitive" } },
				{ lastName: { contains: term, mode: "insensitive" } },
				{ email: { contains: term, mode: "insensitive" } },
				{ phone: { contains: term } },
				...this.phoneMatch(term),
			],
		};
	}

	private phoneMatch(term: string): Prisma.ContactWhereInput[] {
		const phoneNormalized = normalizePhone(term);

		return phoneNormalized
			? [{ phoneNormalized: { contains: phoneNormalized } }]
			: [];
	}

	private buildWhere(input: ContactListInput): Prisma.ContactWhereInput {
		const where: Prisma.ContactWhereInput = {
			...this.searchFilter(input.q),
		};

		if (input.source !== FACET_ALL) {
			where.source = input.source as RecordSource;
		}

		return where;
	}

	private async facetCounts(input: ContactListInput) {
		const where = this.searchFilter(input.q);

		const [sources, verifications] = await Promise.all([
			this.db.contact.groupBy({
				by: ["source"],
				where,
				_count: { _all: true },
			}),
			this.db.contact.groupBy({
				by: ["verification"],
				where,
				_count: { _all: true },
			}),
		]);

		return {
			source: countsByKey(sources, "source"),
			verification: countsByKey(verifications, "verification"),
		};
	}

	private translate(error: unknown, id: string): unknown {
		if (error instanceof PrismaNamespace.PrismaClientKnownRequestError) {
			if (error.code === "P2025") {
				return new NotFoundException(`Aucun client avec l’identifiant ${id}.`);
			}
			if (error.code === "P2002") {
				return new ConflictException(
					"Un autre client utilise déjà cette adresse e-mail ou ce numéro.",
				);
			}
		}
		return error;
	}
}

function duplicateMessage(
	what: string,
	existing: {
		firstName: string;
		lastName: string | null;
		deletedAt: Date | null;
	},
): string {
	const name = [existing.firstName, existing.lastName]
		.filter(Boolean)
		.join(" ");

	return existing.deletedAt
		? `${what} ${name}, client supprimé : restaurez-le depuis Paramètres → Corbeille.`
		: `${what} ${name}.`;
}
