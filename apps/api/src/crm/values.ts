import type { Prisma } from "@crm/db";
import { Prisma as PrismaNamespace } from "@crm/db";
import { minorUnitsOf } from "@crm/db/currency";
import { BadRequestException } from "@nestjs/common";

export function toCents(amount: Prisma.Decimal | null): number | null {
	return amount === null ? null : amount.times(100).toNumber();
}

export function fromCents(cents: number | null | undefined): number | null {
	return cents === null || cents === undefined ? null : cents / 100;
}

export function decimalFromCents(
	cents: number | null | undefined,
): Prisma.Decimal | null {
	return cents === null || cents === undefined
		? null
		: new PrismaNamespace.Decimal(cents).dividedBy(100);
}

export function assertWholeAmounts(
	currency: string | null | undefined,
	...amountsCents: Array<number | null | undefined>
): void {
	if (!currency || minorUnitsOf(currency) !== 0) return;

	if (amountsCents.some((cents) => (cents ?? 0) % 100 !== 0)) {
		throw new BadRequestException(
			"Cette monnaie n’a pas de décimales : saisissez un montant entier.",
		);
	}
}

export function blankToNull(value: string): string | null {
	const trimmed = value.trim();
	return trimmed === "" ? null : trimmed;
}

export function normalizeEmail(value: string): string | null {
	return blankToNull(value)?.toLowerCase() ?? null;
}

export function parseDate(value: string | null | undefined): Date | null {
	if (value === null || value === undefined || value === "") return null;
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) {
		throw new BadRequestException(`« ${value} » n’est pas une date.`);
	}
	return date;
}
