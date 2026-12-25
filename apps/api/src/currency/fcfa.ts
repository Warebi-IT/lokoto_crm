import type { Db } from "@crm/db";
import { Prisma } from "@crm/db";
import { normalizeCurrency } from "@crm/db/currency";
import { resolveRate } from "@crm/db/fx";
import { BUSINESS_CURRENCY } from "./currency.contracts";

type Factor = Prisma.Decimal | null;

export type FcfaRates = ReadonlyMap<string, Factor>;

const ONE = new Prisma.Decimal(1);

export function isFcfa(currency: string | null | undefined): boolean {
	return normalizeCurrency(currency) === BUSINESS_CURRENCY;
}

export async function fcfaRates(
	db: Db,
	currencies: Iterable<string | null | undefined>,
): Promise<FcfaRates> {
	const rates = new Map<string, Factor>();
	for (const raw of currencies) {
		const currency = normalizeCurrency(raw);
		if (!currency || currency === BUSINESS_CURRENCY || rates.has(currency))
			continue;
		const rate = await resolveRate(db, BUSINESS_CURRENCY, currency);
		rates.set(currency, rate?.rate ?? null);
	}
	return rates;
}

export function fcfaFactor(
	row: {
		currency: string | null | undefined;
		fxRate?: Prisma.Decimal | number | null;
		baseCurrency?: string | null;
	},
	rates: FcfaRates,
): Factor {
	const currency = normalizeCurrency(row.currency);
	if (!currency || currency === BUSINESS_CURRENCY) return ONE;
	if (
		row.fxRate !== null &&
		row.fxRate !== undefined &&
		isFcfa(row.baseCurrency)
	)
		return new Prisma.Decimal(row.fxRate);
	return rates.get(currency) ?? null;
}

export function centsInFcfa(cents: number, factor: Factor): number;
export function centsInFcfa(
	cents: number | null,
	factor: Factor,
): number | null;
export function centsInFcfa(
	cents: number | null,
	factor: Factor,
): number | null {
	if (cents === null || factor === null || factor.equals(ONE)) return cents;
	return new Prisma.Decimal(cents)
		.dividedBy(100)
		.times(factor)
		.toDecimalPlaces(0)
		.times(100)
		.toNumber();
}

export function toFcfa<T extends object>(
	row: T,
	currencyKey: keyof T & string,
	moneyKeys: readonly (keyof T & string)[],
	factor: Factor,
): T {
	const currency = row[currencyKey] as unknown as string | null | undefined;
	if (factor === null || isFcfa(currency) || currency === null) return row;
	const next = { ...row } as Record<string, unknown>;
	for (const key of moneyKeys) {
		const value = next[key];
		if (typeof value === "number") next[key] = centsInFcfa(value, factor);
	}
	next[currencyKey] = BUSINESS_CURRENCY;
	return next as T;
}
