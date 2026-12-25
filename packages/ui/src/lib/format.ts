export const APP_LOCALE = "fr-FR";
export const APP_TIME_ZONE = "Africa/Dakar";

export function formatCount(
	count: number,
	noun: string,
	plural = `${noun}s`,
): string {
	return `${count} ${count < 2 ? noun : plural}`;
}

const WELL_FORMED_CURRENCY_CODE = /^[A-Za-z]{3}$/;
const percentFormat = new Intl.NumberFormat(APP_LOCALE, {
	style: "percent",
	maximumFractionDigits: 0,
});

function displayCurrencyCode(currency: string): string {
	return WELL_FORMED_CURRENCY_CODE.test(currency)
		? currency.toUpperCase()
		: "XOF";
}

const currencyDigits = new Map<string, number>();

function fractionDigits(code: string): number {
	const cached = currencyDigits.get(code);
	if (cached !== undefined) return cached;

	const digits =
		new Intl.NumberFormat("en-US", {
			style: "currency",
			currency: code,
		}).resolvedOptions().maximumFractionDigits ?? 2;

	currencyDigits.set(code, digits);
	return digits;
}

function formatFrancs(amount: number, compact: boolean): string {
	const digits = new Intl.NumberFormat(APP_LOCALE, {
		notation: compact ? "compact" : "standard",
		maximumFractionDigits: compact ? 1 : 0,
	}).format(amount);

	return `${digits.replace(/\s/g, "\u00a0")}\u00a0FCFA`;
}

export function formatMoney(cents: number, currency = "XOF"): string {
	const code = displayCurrencyCode(currency);
	if (code === "XOF") return formatFrancs(cents / 100, false);
	const whole = cents % 100 === 0;
	const digits = fractionDigits(code);

	return new Intl.NumberFormat(APP_LOCALE, {
		style: "currency",
		currency: code,
		minimumFractionDigits: whole ? 0 : Math.min(2, digits),
		maximumFractionDigits: whole ? 0 : digits,
	}).format(cents / 100);
}

export function formatMoneyCompact(cents: number, currency = "XOF"): string {
	const code = displayCurrencyCode(currency);
	if (code === "XOF") return formatFrancs(cents / 100, true);

	return new Intl.NumberFormat(APP_LOCALE, {
		style: "currency",
		currency: code,
		notation: "compact",
		maximumFractionDigits: cents % 100_000 === 0 ? 0 : 1,
	}).format(cents / 100);
}

export function formatPercent(rate: number): string {
	return percentFormat.format(rate);
}

const dayFormat = new Intl.DateTimeFormat(APP_LOCALE, {
	month: "short",
	day: "numeric",
	year: "numeric",
});

const shortDayFormat = new Intl.DateTimeFormat(APP_LOCALE, {
	month: "short",
	day: "numeric",
});

function pad(value: number): string {
	return String(value).padStart(2, "0");
}

export function toDay(date: Date): string {
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromDay(value: string | null | undefined): Date | undefined {
	if (!value) return undefined;
	const [year, month, day] = value.slice(0, 10).split("-").map(Number);
	if (!year || !month || !day) return undefined;
	const date = new Date(year, month - 1, day);
	return Number.isNaN(date.getTime()) ? undefined : date;
}

export function formatDay(value: string | null | undefined): string {
	const date = fromDay(value);
	return date ? dayFormat.format(date) : (value ?? "—");
}

export function formatShortDay(value: string | null | undefined): string {
	const date = fromDay(value);
	if (!date) return value ?? "—";
	return date.getFullYear() === new Date().getFullYear()
		? shortDayFormat.format(date)
		: dayFormat.format(date);
}

export function initialsFromName(name: string | null | undefined): string {
	const parts = (name ?? "")
		.split(/\s+/)
		.map((part) => part.replace(/[^\p{L}\p{N}]/gu, ""))
		.filter(Boolean);
	const first = parts[0];
	if (!first) return "?";
	if (parts.length === 1) return first.slice(0, 2).toUpperCase();
	const last = parts[parts.length - 1] ?? first;
	return (first.slice(0, 1) + last.slice(0, 1)).toUpperCase();
}

export function dayInAppZone(date: Date = new Date()): string {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: APP_TIME_ZONE,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(date);
}

export function parseAmount(value: string): number {
	const normalized = value.replace(/\s/g, "").replace(",", ".");
	return normalized === "" ? Number.NaN : Number(normalized);
}
