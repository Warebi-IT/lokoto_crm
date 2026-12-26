import { randomUUID } from "node:crypto";
import {
	ActivityType,
	AuditAction,
	type Db,
	InvoiceKind,
	InvoiceStatus,
	PenaltyStatus,
	type Prisma,
	Prisma as PrismaNamespace,
	RentalContractStatus,
} from "@crm/db";
import { minorUnitsOf } from "@crm/db/currency";
import { requireTenant } from "@crm/db/tenant";
import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { recordAudit } from "../audit/audit-log";
import { BusinessRuleError } from "../crm/business-rule";
import { limitHeavyWork } from "../crm/rate-limit";
import { toCents } from "../crm/values";
import {
	centsInFcfa,
	type FcfaRates,
	fcfaFactor,
	fcfaRates,
	isFcfa,
	toFcfa,
} from "../currency/fcfa";
import { InjectDatabase } from "../database/database.constants";
import {
	type AgencyParty,
	frenchDate,
	money,
	renderPdf,
} from "../documents/pdf";
import { assertAllowed } from "../permissions/actor";
import type { OpenedFile } from "../storage/private-files";
import {
	privateStorageEnabled,
	putPrivate,
	readPrivate,
} from "../storage/private-storage";
import {
	countsByKey,
	FACET_ALL,
	paginate,
	resolveOrderBy,
} from "../trpc/list-input";
import type { CreditNoteInput, InvoiceListInput } from "./invoices.contracts";
import {
	CHARGE_SELECT,
	contractLines,
	ensureDraft,
	ISSUED_STATUSES,
	linesTotal,
	lockContract,
	nextNumber,
	paidAmount,
	syncPaidStatus,
} from "./ledger";

export interface InvoiceParties {
	agency: AgencyParty;
	customer: { name: string; phone: string | null; email: string | null };
	rental: {
		vehicle: string;
		startDate: string;
		endDate: string;
	};
}

export const AGENCY_PARTY_SELECT = {
	name: true,
	address: true,
	district: true,
	city: true,
	phone: true,
	ninea: true,
	rccm: true,
	logo: true,
} as const;

const PARTY_SELECT = {
	startDate: true,
	endDate: true,
	contact: {
		select: {
			firstName: true,
			lastName: true,
			phone: true,
			email: true,
		},
	},
	vehicle: { select: { make: true, model: true, plateNumber: true } },
} as const;

const INVOICE_SELECT = {
	id: true,
	kind: true,
	status: true,
	number: true,
	issuedAt: true,
	currency: true,
	vatRate: true,
	subtotal: true,
	vatAmount: true,
	total: true,
	parties: true,
	cancelledReason: true,
	pdfPath: true,
	rentalContractId: true,
	createdAt: true,
	lines: {
		orderBy: { position: "asc" },
		select: {
			kind: true,
			label: true,
			quantity: true,
			unitPrice: true,
			total: true,
		},
	},
	rentalContract: {
		select: {
			...CHARGE_SELECT,
			contact: PARTY_SELECT.contact,
			vehicle: PARTY_SELECT.vehicle,
		},
	},
} as const;

type InvoiceRow = Prisma.InvoiceGetPayload<{ select: typeof INVOICE_SELECT }>;

const STATUS_LABEL: Record<InvoiceStatus, string> = {
	DRAFT: "Brouillon",
	ISSUED: "Émise",
	PAID: "Payée",
	CANCELLED: "Annulée",
};

const SORTABLE: Record<
	string,
	(dir: Prisma.SortOrder) => Prisma.InvoiceOrderByWithRelationInput[]
> = {
	number: (dir) => [{ number: { sort: dir, nulls: "last" } }],
	issuedAt: (dir) => [{ issuedAt: { sort: dir, nulls: "first" } }],
	status: (dir) => [{ status: dir }, { createdAt: "desc" }],
	contact: (dir) => [{ rentalContract: { contact: { firstName: dir } } }],
	createdAt: (dir) => [{ createdAt: dir }],
};

const EXPORT_LIMIT = 5000;

function fullName(contact: { firstName: string; lastName: string | null }) {
	return [contact.firstName, contact.lastName].filter(Boolean).join(" ");
}

function periodRange(period: string, now: Date) {
	const year = now.getUTCFullYear();
	const month = now.getUTCMonth();

	if (period === "this_month") {
		return {
			gte: new Date(Date.UTC(year, month, 1)),
			lt: new Date(Date.UTC(year, month + 1, 1)),
		};
	}
	if (period === "last_month") {
		return {
			gte: new Date(Date.UTC(year, month - 1, 1)),
			lt: new Date(Date.UTC(year, month, 1)),
		};
	}
	if (period === "this_year") {
		return {
			gte: new Date(Date.UTC(year, 0, 1)),
			lt: new Date(Date.UTC(year + 1, 0, 1)),
		};
	}

	return null;
}

function split(
	total: PrismaNamespace.Decimal,
	rate: PrismaNamespace.Decimal,
	currency: string,
) {
	const subtotal = total
		.dividedBy(rate.dividedBy(100).plus(1))
		.toDecimalPlaces(minorUnitsOf(currency));

	return { subtotal, vatAmount: total.minus(subtotal) };
}

function csvCell(value: string): string {
	const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;

	return `"${safe.replaceAll('"', '""')}"`;
}

@Injectable()
export class InvoicesService {
	private readonly logger = new Logger(InvoicesService.name);

	constructor(@InjectDatabase() private readonly db: Db) {}

	async list(input: InvoiceListInput) {
		const where = this.buildWhere(input);
		const { skip, take } = paginate(input);
		const vatRate = await this.vatRate();

		const [rows, total, statuses, contacts] = await Promise.all([
			this.db.invoice.findMany({
				where,
				skip,
				take,
				orderBy: resolveOrderBy(input, SORTABLE, [{ createdAt: "desc" }]),
				select: INVOICE_SELECT,
			}),
			this.db.invoice.count({ where }),
			this.db.invoice.groupBy({
				by: ["status"],
				where: this.buildWhere({ ...input, status: FACET_ALL }),
				_count: { _all: true },
			}),
			this.db.contact.findMany({
				where: { rentalContracts: { some: { invoices: { some: {} } } } },
				select: { id: true, firstName: true, lastName: true },
				orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
				take: 100,
			}),
		]);

		const rates = await this.ratesFor(rows);

		return {
			rows: rows.map((row) => this.present(row, vatRate, rates)),
			total,
			facetCounts: { status: countsByKey(statuses, "status") },
			contacts: contacts.map((contact) => ({
				id: contact.id,
				name: fullName(contact),
			})),
		};
	}

	async byId(id: string) {
		const row = await this.find(id);

		return this.present(row, await this.vatRate(), await this.ratesFor([row]));
	}

	async forContract(rentalContractId: string) {
		const contract = await this.db.rentalContract.findUnique({
			where: { id: rentalContractId },
			select: CHARGE_SELECT,
		});

		if (!contract) {
			throw new NotFoundException(
				`Aucun contrat avec l’identifiant ${rentalContractId}.`,
			);
		}

		const [rows, vatRate] = await Promise.all([
			this.db.invoice.findMany({
				where: { rentalContractId },
				orderBy: { createdAt: "asc" },
				select: INVOICE_SELECT,
			}),
			this.vatRate(),
		]);
		const issued = rows.find(
			(row) =>
				row.kind === InvoiceKind.INVOICE &&
				ISSUED_STATUSES.some((status) => status === row.status),
		);
		const due = issued?.total ?? linesTotal(contractLines(contract));
		const paid = paidAmount(contract);

		const rates = await fcfaRates(this.db, [
			contract.currency,
			...rows.map((row) => row.currency),
		]);
		const money = toFcfa(
			{
				currency: contract.currency,
				dueCents: toCents(due) ?? 0,
				paidCents: toCents(paid) ?? 0,
				balanceCents:
					toCents(PrismaNamespace.Decimal.max(0, due.minus(paid))) ?? 0,
			},
			"currency",
			["dueCents", "paidCents", "balanceCents"],
			fcfaFactor(contract, rates),
		);

		return {
			invoices: rows.map((row) => this.present(row, vatRate, rates)),
			...money,
			canPrepare:
				contract.status === RentalContractStatus.COMPLETED &&
				!rows.some(
					(row) =>
						row.kind === InvoiceKind.INVOICE &&
						row.status !== InvoiceStatus.CANCELLED,
				),
		};
	}

	async balances(rentalContractIds: string[]) {
		if (rentalContractIds.length === 0) return {};

		const [contracts, issued] = await Promise.all([
			this.db.rentalContract.findMany({
				where: { id: { in: rentalContractIds } },
				select: { ...CHARGE_SELECT, id: true },
			}),
			this.db.invoice.findMany({
				where: {
					rentalContractId: { in: rentalContractIds },
					kind: InvoiceKind.INVOICE,
					status: { in: [...ISSUED_STATUSES] },
				},
				orderBy: { createdAt: "asc" },
				select: { rentalContractId: true, total: true },
			}),
		]);

		const issuedTotal = new Map<string, PrismaNamespace.Decimal>();
		for (const row of issued) {
			if (row.rentalContractId && !issuedTotal.has(row.rentalContractId)) {
				issuedTotal.set(row.rentalContractId, row.total);
			}
		}

		const rates = await fcfaRates(
			this.db,
			contracts.map((contract) => contract.currency),
		);

		return Object.fromEntries(
			contracts.map((contract) => {
				const due =
					issuedTotal.get(contract.id) ?? linesTotal(contractLines(contract));
				const paid = paidAmount(contract);
				return [
					contract.id,
					toFcfa(
						{
							currency: contract.currency,
							dueCents: toCents(due) ?? 0,
							paidCents: toCents(paid) ?? 0,
							balanceCents:
								toCents(PrismaNamespace.Decimal.max(0, due.minus(paid))) ?? 0,
						},
						"currency",
						["dueCents", "paidCents", "balanceCents"],
						fcfaFactor(contract, rates),
					),
				];
			}),
		);
	}

	async prepare(rentalContractId: string) {
		assertAllowed("invoice.charge");

		const id = await this.db.$transaction(async (tx) => {
			await lockContract(tx, rentalContractId);
			const contract = await tx.rentalContract.findUnique({
				where: { id: rentalContractId },
				select: { id: true, status: true, currency: true },
			});

			if (!contract) {
				throw new NotFoundException(
					`Aucun contrat avec l’identifiant ${rentalContractId}.`,
				);
			}

			this.assertClosed(contract.status);

			return await ensureDraft(tx, contract);
		});

		return { id };
	}

	async issue(id: string, userId: string) {
		assertAllowed("invoice.charge");

		const draft = await this.find(id);
		this.assertDraft(draft.status);

		const number = await this.db.$transaction(async (tx) => {
			await lockContract(tx, draft.rentalContractId);

			const contract = await tx.rentalContract.findUniqueOrThrow({
				where: { id: draft.rentalContractId },
				select: {
					...CHARGE_SELECT,
					contact: PARTY_SELECT.contact,
					vehicle: PARTY_SELECT.vehicle,
				},
			});
			this.assertClosed(contract.status);

			if (contract.lateFeeStatus === PenaltyStatus.PENDING) {
				throw new BusinessRuleError(
					"PENALITE_A_VALIDER",
					"Le gérant doit d’abord valider ou annuler la pénalité de retard.",
				);
			}

			const agency = await tx.organization.findUniqueOrThrow({
				where: { id: requireTenant() },
				select: { ...AGENCY_PARTY_SELECT, vatRate: true },
			});
			const { vatRate, ...party } = agency;
			const lines = contractLines(contract);
			const total = linesTotal(lines);
			const issuedAt = new Date();
			const numbering = await nextNumber(
				tx,
				InvoiceKind.INVOICE,
				issuedAt.getUTCFullYear(),
			);
			const parties: InvoiceParties = {
				agency: party,
				customer: {
					name: fullName(contract.contact),
					phone: contract.contact.phone,
					email: contract.contact.email,
				},
				rental: {
					vehicle: `${contract.vehicle.make} ${contract.vehicle.model} · ${contract.vehicle.plateNumber}`,
					startDate: contract.startDate.toISOString(),
					endDate: contract.endDate.toISOString(),
				},
			};

			const { count } = await tx.invoice.updateMany({
				where: { id, status: InvoiceStatus.DRAFT },
				data: {
					...numbering,
					status: InvoiceStatus.ISSUED,
					issuedAt,
					currency: contract.currency,
					vatRate,
					total,
					...split(total, vatRate, contract.currency),
					parties: parties as unknown as Prisma.InputJsonValue,
				},
			});
			if (count !== 1) this.assertDraft(InvoiceStatus.ISSUED);

			await tx.invoiceLine.createMany({
				data: lines.map((line, position) => ({
					...line,
					invoiceId: id,
					position,
				})),
			});

			await tx.activity.create({
				data: {
					type: ActivityType.STAGE_CHANGE,
					subject: `Facture ${numbering.number} émise`,
					occurredAt: issuedAt,
					rentalContractId: draft.rentalContractId,
					contactId: contract.contactId,
					createdById: userId,
					meta: { invoiceId: id },
				},
			});

			await syncPaidStatus(tx, draft.rentalContractId);

			return numbering.number;
		});

		await this.store(id);
		this.logger.log({ message: "Invoice issued", invoiceId: id, number });

		return { id, number };
	}

	async creditNote(input: CreditNoteInput, userId: string) {
		assertAllowed("invoice.cancelOrDiscount");

		const original = await this.find(input.id);

		const created = await this.db.$transaction(async (tx) => {
			await lockContract(tx, original.rentalContractId);

			const issuedAt = new Date();
			const { count } = await tx.invoice.updateMany({
				where: {
					id: original.id,
					kind: InvoiceKind.INVOICE,
					status: { in: ISSUED_STATUSES },
				},
				data: {
					status: InvoiceStatus.CANCELLED,
					cancelledAt: issuedAt,
					cancelledReason: input.reason,
				},
			});

			if (count !== 1) {
				throw new BusinessRuleError(
					"FACTURE_VERROUILLEE",
					"Seule une facture émise peut être annulée par un avoir.",
				);
			}

			const numbering = await nextNumber(
				tx,
				InvoiceKind.CREDIT_NOTE,
				issuedAt.getUTCFullYear(),
			);
			const note = await tx.invoice.create({
				data: {
					...numbering,
					kind: InvoiceKind.CREDIT_NOTE,
					status: InvoiceStatus.ISSUED,
					rentalContractId: original.rentalContractId,
					creditedId: original.id,
					issuedAt,
					currency: original.currency,
					vatRate: original.vatRate,
					subtotal: original.subtotal.negated(),
					vatAmount: original.vatAmount.negated(),
					total: original.total.negated(),
					parties: original.parties ?? undefined,
					cancelledReason: input.reason,
				},
				select: { id: true, number: true },
			});

			await tx.invoiceLine.createMany({
				data: original.lines.map((line, position) => ({
					kind: line.kind,
					label: line.label,
					quantity: line.quantity,
					unitPrice: line.unitPrice.negated(),
					total: line.total.negated(),
					invoiceId: note.id,
					position,
				})),
			});

			await ensureDraft(tx, {
				id: original.rentalContractId,
				currency: original.currency,
			});

			await recordAudit(tx, {
				action: AuditAction.INVOICE_CREDITED,
				entityType: "invoice",
				entityId: original.id,
				entityLabel: original.number,
				before: { status: original.status, total: original.total },
				after: {
					status: InvoiceStatus.CANCELLED,
					creditNote: note.number,
					reason: input.reason,
					currency: original.currency,
				},
			});

			await tx.activity.create({
				data: {
					type: ActivityType.STAGE_CHANGE,
					subject: `Avoir ${note.number} sur la facture ${original.number}`,
					body: input.reason,
					occurredAt: issuedAt,
					rentalContractId: original.rentalContractId,
					contactId: original.rentalContract.contactId,
					createdById: userId,
					meta: { invoiceId: note.id },
				},
			});

			return note;
		});

		await this.store(created.id);
		this.logger.log({ message: "Credit note issued", invoiceId: created.id });

		return { id: created.id, number: created.number };
	}

	async pdf(id: string) {
		await limitHeavyWork(this.db);
		const file = await this.file(id);

		return {
			fileName: file.fileName ?? "facture.pdf",
			base64: file.bytes.toString("base64"),
		};
	}

	async file(id: string): Promise<OpenedFile> {
		const invoice = await this.find(id);

		if (invoice.status === InvoiceStatus.DRAFT || !invoice.number) {
			throw new BusinessRuleError(
				"FACTURE_VERROUILLEE",
				"Le PDF est disponible une fois la facture émise.",
			);
		}

		const fileName = `${invoice.number}.pdf`;
		const stored =
			invoice.pdfPath && privateStorageEnabled()
				? await readPrivate(invoice.pdfPath)
				: null;
		if (stored) return { bytes: stored.bytes, fileName };

		return { bytes: Buffer.from(await this.render(invoice)), fileName };
	}

	async exportCsv(input: InvoiceListInput) {
		await limitHeavyWork(this.db);
		assertAllowed("invoice.charge");

		const rows = await this.db.invoice.findMany({
			where: {
				AND: [this.buildWhere(input), { number: { not: null } }],
			},
			orderBy: [{ issuedAt: "asc" }, { number: "asc" }],
			take: EXPORT_LIMIT,
			select: INVOICE_SELECT,
		});
		const header = ["Numéro", "Date", "Client", "HT", "TTC", "Statut"];
		const body = rows.map((row) => {
			const parties = row.parties as unknown as InvoiceParties | null;

			return [
				csvCell(row.number ?? ""),
				csvCell(row.issuedAt ? frenchDate(row.issuedAt) : ""),
				csvCell(parties?.customer.name ?? ""),
				row.subtotal.toString(),
				row.total.toString(),
				csvCell(STATUS_LABEL[row.status]),
			];
		});

		return {
			fileName: "factures.csv",
			content: `﻿${[header, ...body].map((row) => row.join(";")).join("\r\n")}`,
		};
	}

	private async render(invoice: InvoiceRow) {
		const parties = invoice.parties as unknown as InvoiceParties;
		const amount = (value: PrismaNamespace.Decimal) =>
			money(value.toNumber(), invoice.currency);
		const credit = invoice.kind === InvoiceKind.CREDIT_NOTE;

		return await renderPdf({
			title: `${credit ? "Avoir" : "Facture"} ${invoice.number}`,
			subtitle: [
				`Date : ${frenchDate(invoice.issuedAt ?? invoice.createdAt)}`,
				...(credit && invoice.cancelledReason
					? [`Motif : ${invoice.cancelledReason}`]
					: []),
			],
			agency: parties.agency,
			blocks: [
				{
					title: "Client",
					lines: [
						parties.customer.name,
						parties.customer.phone ?? "",
						parties.customer.email ?? "",
					].filter(Boolean),
				},
				{
					title: "Location",
					lines: [
						parties.rental.vehicle,
						`Du ${frenchDate(parties.rental.startDate)} au ${frenchDate(parties.rental.endDate)}`,
					],
				},
				{
					table: {
						headers: ["Désignation", "Qté", "Prix unitaire TTC", "Total TTC"],
						widths: [0.46, 0.08, 0.23, 0.23],
						rows: invoice.lines.map((line) => [
							line.label,
							String(line.quantity),
							amount(line.unitPrice),
							amount(line.total),
						]),
					},
				},
				{
					lines: [
						`Total HT : ${amount(invoice.subtotal)}`,
						invoice.vatRate.isZero()
							? "TVA non applicable"
							: `TVA ${invoice.vatRate.toNumber().toLocaleString("fr-FR")} % : ${amount(invoice.vatAmount)}`,
						`Total TTC : ${amount(invoice.total)}`,
					],
				},
			],
		});
	}

	private async store(id: string): Promise<void> {
		if (!privateStorageEnabled()) return;

		try {
			const invoice = await this.find(id);
			const pdfPath = await putPrivate(
				`invoices/${requireTenant()}/${invoice.number}-${randomUUID()}.pdf`,
				Buffer.from(await this.render(invoice)),
				"application/pdf",
			);
			await this.db.invoice.update({
				where: { id },
				data: { pdfPath },
			});
		} catch (error) {
			this.logger.error(
				{ message: "Failed to store the invoice PDF", invoiceId: id },
				error instanceof Error ? error.stack : undefined,
			);
		}
	}

	private async ratesFor(rows: InvoiceRow[]): Promise<FcfaRates> {
		return fcfaRates(
			this.db,
			rows.flatMap((row) => [row.currency, row.rentalContract.currency]),
		);
	}

	private present(
		row: InvoiceRow,
		vatRate: PrismaNamespace.Decimal,
		rates: FcfaRates,
	) {
		const draft = row.status === InvoiceStatus.DRAFT;
		const lines = draft ? contractLines(row.rentalContract) : row.lines;
		const total = draft
			? linesTotal(contractLines(row.rentalContract))
			: row.total;
		const rate = draft ? vatRate : row.vatRate;
		const currency = draft ? row.rentalContract.currency : row.currency;
		const amounts = draft
			? split(total, rate, currency)
			: { subtotal: row.subtotal, vatAmount: row.vatAmount };
		const factor = fcfaFactor(
			currency === row.rentalContract.currency
				? { ...row.rentalContract, currency }
				: { currency },
			rates,
		);
		const inFcfa = (cents: number) =>
			isFcfa(currency) ? cents : centsInFcfa(cents, factor);
		const shownCurrency = factor === null ? currency : "XOF";

		return {
			id: row.id,
			kind: row.kind,
			status: row.status,
			number: row.number,
			issuedAt: row.issuedAt?.toISOString() ?? null,
			createdAt: row.createdAt.toISOString(),
			currency: shownCurrency,
			vatRate: rate.toNumber(),
			subtotalCents: inFcfa(toCents(amounts.subtotal) ?? 0),
			vatCents: inFcfa(toCents(amounts.vatAmount) ?? 0),
			totalCents: inFcfa(toCents(total) ?? 0),
			cancelledReason: row.cancelledReason,
			rentalContractId: row.rentalContractId,
			customerName: fullName(row.rentalContract.contact),
			penaltyPending:
				draft && row.rentalContract.lateFeeStatus === PenaltyStatus.PENDING,
			lines: lines.map((line) => ({
				kind: line.kind,
				label: line.label,
				quantity: line.quantity,
				unitPriceCents: inFcfa(toCents(line.unitPrice) ?? 0),
				totalCents: inFcfa(toCents(line.total) ?? 0),
			})),
		};
	}

	private async find(id: string): Promise<InvoiceRow> {
		const row = await this.db.invoice.findUnique({
			where: { id },
			select: INVOICE_SELECT,
		});

		if (!row) {
			throw new NotFoundException(`Aucune facture avec l’identifiant ${id}.`);
		}

		return row;
	}

	private async vatRate(): Promise<PrismaNamespace.Decimal> {
		const agency = await this.db.organization.findUniqueOrThrow({
			where: { id: requireTenant() },
			select: { vatRate: true },
		});

		return agency.vatRate;
	}

	private assertDraft(status: InvoiceStatus): void {
		if (status !== InvoiceStatus.DRAFT) {
			throw new BusinessRuleError(
				"FACTURE_VERROUILLEE",
				"Cette facture est déjà émise : elle ne se modifie plus.",
			);
		}
	}

	private assertClosed(status: RentalContractStatus): void {
		if (status !== RentalContractStatus.COMPLETED) {
			throw new BusinessRuleError(
				"TRANSITION_INTERDITE",
				"La facture s’établit à la clôture du contrat.",
			);
		}
	}

	private buildWhere(input: InvoiceListInput): Prisma.InvoiceWhereInput {
		const where: Prisma.InvoiceWhereInput = {};
		const term = input.q.trim();

		if (term) {
			const contains = { contains: term, mode: "insensitive" as const };
			where.OR = [
				{ number: contains },
				{ rentalContract: { contact: { firstName: contains } } },
				{ rentalContract: { contact: { lastName: contains } } },
			];
		}
		if (input.status !== FACET_ALL) {
			where.status = input.status as InvoiceStatus;
		}
		if (input.contact !== FACET_ALL) {
			where.rentalContract = { contactId: input.contact };
		}

		const range = periodRange(input.period, new Date());
		if (range) where.issuedAt = range;

		return where;
	}
}
