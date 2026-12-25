import { randomUUID } from "node:crypto";
import {
	type Db,
	DepositStatus,
	InvoiceKind,
	InvoiceLineKind,
	InvoiceStatus,
	PaymentStatus,
	PaymentType,
	type Prisma,
	Prisma as PrismaNamespace,
} from "@crm/db";
import { requireTenant } from "@crm/db/tenant";
import { BusinessRuleError } from "../crm/business-rule";

type Client = Db | Prisma.TransactionClient;
type Decimal = PrismaNamespace.Decimal;

const DAY_MS = 24 * 60 * 60 * 1000;

const SETTLING_TYPES = [
	PaymentType.RENTAL_FEE,
	PaymentType.EXTRA_FEE,
	PaymentType.PENALTY,
	PaymentType.MAINTENANCE_CHARGE,
];

export const ISSUED_STATUSES = [InvoiceStatus.ISSUED, InvoiceStatus.PAID];

export const CHARGE_SELECT = {
	id: true,
	status: true,
	contactId: true,
	currency: true,
	fxRate: true,
	baseCurrency: true,
	startDate: true,
	endDate: true,
	pricePerDay: true,
	driverDailySupplement: true,
	deliveryFee: true,
	extraMileageAmount: true,
	lateDays: true,
	lateFee: true,
	lateFeeStatus: true,
	damageAmount: true,
	depositCurrency: true,
	depositStatus: true,
	depositReturnedAmount: true,
	payments: {
		where: { status: PaymentStatus.COMPLETED },
		select: { type: true, amount: true, currency: true },
	},
	incidents: { select: { depositDeductedAmount: true } },
} as const;

export type ChargeRow = Prisma.RentalContractGetPayload<{
	select: typeof CHARGE_SELECT;
}>;

export interface Line {
	kind: InvoiceLineKind;
	label: string;
	quantity: number;
	unitPrice: Decimal;
	total: Decimal;
}

const zero = () => new PrismaNamespace.Decimal(0);

const sum = (values: (Decimal | null)[]) =>
	values.reduce<Decimal>(
		(total, value) => (value ? total.plus(value) : total),
		zero(),
	);

export function daysBetween(start: Date, end: Date): number {
	return Math.max(1, Math.ceil((end.getTime() - start.getTime()) / DAY_MS));
}

function heldFrom(contract: ChargeRow): Decimal {
	return sum(
		contract.payments
			.filter(
				(payment) =>
					payment.type === PaymentType.DEPOSIT &&
					payment.currency === contract.depositCurrency,
			)
			.map((payment) => payment.amount),
	);
}

export function depositApplied(contract: ChargeRow): Decimal {
	if (
		contract.depositStatus === DepositStatus.HELD ||
		contract.depositReturnedAmount === null ||
		contract.depositCurrency !== contract.currency
	) {
		return zero();
	}

	return PrismaNamespace.Decimal.max(
		zero(),
		heldFrom(contract).minus(contract.depositReturnedAmount),
	);
}

function damageCharge(contract: ChargeRow): Decimal {
	if (contract.damageAmount !== null) return contract.damageAmount;

	const fromIncidents = sum(
		contract.incidents.map((incident) => incident.depositDeductedAmount),
	);

	return fromIncidents.isZero() ? depositApplied(contract) : fromIncidents;
}

export function contractLines(contract: ChargeRow): Line[] {
	const days = daysBetween(contract.startDate, contract.endDate);
	const line = (
		kind: InvoiceLineKind,
		label: string,
		quantity: number,
		unitPrice: Decimal,
	): Line => ({
		kind,
		label,
		quantity,
		unitPrice,
		total: unitPrice.times(quantity),
	});
	const lines = [
		line(InvoiceLineKind.RENTAL, "Location", days, contract.pricePerDay),
		line(
			InvoiceLineKind.DRIVER,
			"Supplément chauffeur",
			days,
			contract.driverDailySupplement,
		),
		line(InvoiceLineKind.DELIVERY, "Livraison", 1, contract.deliveryFee),
		line(
			InvoiceLineKind.MILEAGE,
			"Kilomètres supplémentaires",
			1,
			contract.extraMileageAmount ?? zero(),
		),
		line(
			InvoiceLineKind.PENALTY,
			`Pénalité de retard (${contract.lateDays} j)`,
			1,
			contract.lateFee,
		),
		line(InvoiceLineKind.DAMAGE, "Dégâts", 1, damageCharge(contract)),
	];

	return lines.filter((entry, index) => index === 0 || !entry.total.isZero());
}

export function linesTotal(lines: Line[]): Decimal {
	return sum(lines.map((line) => line.total));
}

export function paidAmount(contract: ChargeRow): Decimal {
	const payments = sum(
		contract.payments
			.filter((payment) => SETTLING_TYPES.some((type) => type === payment.type))
			.map((payment) => inContractCurrency(contract, payment))
			.filter((amount): amount is Decimal => amount !== null),
	);

	return payments.plus(depositApplied(contract));
}

function inContractCurrency(
	contract: ChargeRow,
	payment: { amount: Decimal; currency: string },
): Decimal | null {
	if (payment.currency === contract.currency) return payment.amount;
	if (
		payment.currency === contract.baseCurrency &&
		contract.fxRate !== null &&
		!contract.fxRate.isZero()
	) {
		return payment.amount.dividedBy(contract.fxRate).toDecimalPlaces(2);
	}
	return null;
}

export async function depositHeld(
	db: Client,
	rentalContractId: string,
	currency: string,
): Promise<Decimal> {
	const paid = await db.payment.aggregate({
		where: {
			rentalContractId,
			type: PaymentType.DEPOSIT,
			status: PaymentStatus.COMPLETED,
			currency,
		},
		_sum: { amount: true },
	});

	return paid._sum.amount ?? zero();
}

export async function assertNotInvoiced(
	db: Client,
	rentalContractId: string,
): Promise<void> {
	const found = await db.invoice.findFirst({
		where: {
			rentalContractId,
			kind: InvoiceKind.INVOICE,
			status: { in: ISSUED_STATUSES },
		},
		select: { number: true },
	});

	if (found) {
		throw new BusinessRuleError(
			"FACTURE_VERROUILLEE",
			`La facture ${found.number} est émise : annulez-la par un avoir avant de modifier ce contrat.`,
		);
	}
}

export async function assertNeverInvoiced(
	db: Client,
	rentalContract: Prisma.RentalContractWhereInput,
): Promise<void> {
	const found = await db.invoice.findFirst({
		where: { rentalContract, status: { not: InvoiceStatus.DRAFT } },
		select: { number: true },
	});

	if (found) {
		throw new BusinessRuleError(
			"FACTURE_VERROUILLEE",
			`La facture ${found.number} doit être conservée : la suppression est impossible.`,
		);
	}
}

export async function ensureDraft(
	db: Client,
	contract: { id: string; currency: string },
): Promise<string> {
	const existing = await db.invoice.findFirst({
		where: {
			rentalContractId: contract.id,
			kind: InvoiceKind.INVOICE,
			status: { not: InvoiceStatus.CANCELLED },
		},
		select: { id: true },
	});

	if (existing) return existing.id;

	const created = await db.invoice.create({
		data: { rentalContractId: contract.id, currency: contract.currency },
		select: { id: true },
	});

	return created.id;
}

export async function syncPaidStatus(
	db: Client,
	rentalContractId: string,
): Promise<void> {
	const invoice = await db.invoice.findFirst({
		where: {
			rentalContractId,
			kind: InvoiceKind.INVOICE,
			status: { in: ISSUED_STATUSES },
		},
		select: { id: true, status: true, total: true },
	});

	if (!invoice) return;

	const contract = await db.rentalContract.findUniqueOrThrow({
		where: { id: rentalContractId },
		select: CHARGE_SELECT,
	});
	const status = paidAmount(contract).greaterThanOrEqualTo(invoice.total)
		? InvoiceStatus.PAID
		: InvoiceStatus.ISSUED;

	if (status !== invoice.status) {
		await db.invoice.update({ where: { id: invoice.id }, data: { status } });
	}
}

export async function lockContract(
	tx: Prisma.TransactionClient,
	rentalContractId: string,
): Promise<void> {
	await tx.$queryRaw`
		SELECT "id" FROM "rentalContract"
		WHERE "id" = ${rentalContractId} AND "organizationId" = ${requireTenant()}
		FOR UPDATE
	`;
}

export async function nextNumber(
	tx: Prisma.TransactionClient,
	kind: InvoiceKind,
	year: number,
): Promise<{ year: number; sequence: number; number: string }> {
	const rows = await tx.$queryRaw<{ last: number }[]>`
		INSERT INTO "invoiceSequence" ("id", "organizationId", "kind", "year", "last")
		VALUES (${randomUUID()}, ${requireTenant()}, ${kind}::"InvoiceKind", ${year}, 1)
		ON CONFLICT ("organizationId", "kind", "year")
		DO UPDATE SET "last" = "invoiceSequence"."last" + 1
		RETURNING "last"
	`;
	const sequence = rows[0]?.last ?? 1;
	const prefix = kind === InvoiceKind.CREDIT_NOTE ? "AV" : "FA";

	return {
		year,
		sequence,
		number: `${prefix}-${year}-${String(sequence).padStart(4, "0")}`,
	};
}

export async function remainingDeposit(
	db: Client,
	rentalContractId: string,
	currency: string,
	exceptIncidentId?: string,
): Promise<Decimal> {
	const held = await depositHeld(db, rentalContractId, currency);
	const deducted = await db.incident.aggregate({
		where: {
			rentalContractId,
			...(exceptIncidentId ? { id: { not: exceptIncidentId } } : {}),
		},
		_sum: { depositDeductedAmount: true },
	});

	return PrismaNamespace.Decimal.max(
		zero(),
		held.minus(deducted._sum.depositDeductedAmount ?? zero()),
	);
}

export async function settleFromIncidents(
	db: Client,
	rentalContractId: string,
): Promise<void> {
	const contract = await db.rentalContract.findUniqueOrThrow({
		where: { id: rentalContractId },
		select: { depositCurrency: true, damageAmount: true },
	});

	if (contract.damageAmount !== null) {
		throw new BusinessRuleError(
			"LITIGE_OUVERT",
			"La caution de ce contrat a été réglée par le litige.",
		);
	}

	const held = await depositHeld(
		db,
		rentalContractId,
		contract.depositCurrency,
	);
	const returned = await remainingDeposit(
		db,
		rentalContractId,
		contract.depositCurrency,
	);
	const untouched = returned.equals(held);

	await db.rentalContract.update({
		where: { id: rentalContractId },
		data: {
			depositStatus: untouched
				? DepositStatus.HELD
				: returned.isZero()
					? DepositStatus.FORFEITED
					: DepositStatus.PARTIALLY_RETURNED,
			depositReturnedAmount: untouched ? null : returned,
		},
	});

	await syncPaidStatus(db, rentalContractId);
}
