export interface CurrencyMeta {
	code: string;
	name: string;
	minorUnits: number;
}

export const DEFAULT_REPORTING_CURRENCY = "XOF";

const CURRENCY_LIST: readonly CurrencyMeta[] = [
	{ code: "USD", name: "Dollar américain", minorUnits: 2 },
	{ code: "EUR", name: "Euro", minorUnits: 2 },
	{ code: "JPY", name: "Yen japonais", minorUnits: 0 },
	{ code: "GBP", name: "Livre sterling", minorUnits: 2 },
	{ code: "CNY", name: "Yuan chinois", minorUnits: 2 },
	{ code: "AUD", name: "Dollar australien", minorUnits: 2 },
	{ code: "CAD", name: "Dollar canadien", minorUnits: 2 },
	{ code: "CHF", name: "Franc suisse", minorUnits: 2 },
	{ code: "HKD", name: "Dollar de Hong Kong", minorUnits: 2 },
	{ code: "SGD", name: "Dollar de Singapour", minorUnits: 2 },
	{ code: "ZAR", name: "Rand sud-africain", minorUnits: 2 },
	{ code: "XOF", name: "Franc CFA (BCEAO)", minorUnits: 0 },
	{ code: "XAF", name: "Franc CFA (BEAC)", minorUnits: 0 },
] as const;

export const CURRENCIES = CURRENCY_LIST;

const BY_CODE = new Map(CURRENCY_LIST.map((entry) => [entry.code, entry]));

export const CURRENCY_CODES: readonly string[] = CURRENCY_LIST.map(
	(entry) => entry.code,
);

const SHAPE = /^[A-Za-z]{3}$/;

export function normalizeCurrency(value: string | null | undefined): string {
	return (value ?? "").trim().toUpperCase();
}

export function isCurrencyCode(value: string | null | undefined): boolean {
	return BY_CODE.has(normalizeCurrency(value));
}

export function currencyMeta(
	value: string | null | undefined,
): CurrencyMeta | null {
	return BY_CODE.get(normalizeCurrency(value)) ?? null;
}

export function currencyName(value: string | null | undefined): string | null {
	return currencyMeta(value)?.name ?? null;
}

export function minorUnitsOf(value: string | null | undefined): number {
	return currencyMeta(value)?.minorUnits ?? 2;
}

export function isWellFormedCurrency(
	value: string | null | undefined,
): boolean {
	return SHAPE.test((value ?? "").trim());
}
