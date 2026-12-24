import { BadRequestException } from "@nestjs/common";
import { z } from "zod";

export const PERIOD_PRESETS = ["today", "week", "month", "custom"] as const;

export const DAY_MS = 24 * 60 * 60 * 1000;

const MAX_DAYS = 366;

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const periodInput = z.object({
	period: z.enum(PERIOD_PRESETS).default("month"),
	from: isoDay.optional(),
	to: isoDay.optional(),
});

export type PeriodInput = z.infer<typeof periodInput>;

export interface Period {
	start: Date;
	end: Date;
	days: number;
	from: string;
	to: string;
}

const midnight = (date: Date) =>
	new Date(
		Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
	);

const parseDay = (value: string) => {
	const date = new Date(`${value}T00:00:00.000Z`);

	if (
		Number.isNaN(date.getTime()) ||
		date.toISOString().slice(0, 10) !== value
	) {
		throw new BadRequestException(`La date ${value} n’existe pas.`);
	}

	return date;
};

export function resolvePeriod(input: PeriodInput, now = new Date()): Period {
	const today = midnight(now);
	let start = today;
	let last = today;

	if (input.period === "week") {
		start = new Date(today.getTime() - 6 * DAY_MS);
	}

	if (input.period === "month") {
		start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
	}

	if (input.period === "custom") {
		if (!input.from || !input.to) {
			throw new BadRequestException(
				"Une période personnalisée demande une date de début et une date de fin.",
			);
		}
		start = parseDay(input.from);
		last = parseDay(input.to);
	}

	const end = new Date(last.getTime() + DAY_MS);
	const days = Math.round((end.getTime() - start.getTime()) / DAY_MS);

	if (days < 1 || days > MAX_DAYS) {
		throw new BadRequestException(
			"La période doit couvrir entre 1 jour et 1 an.",
		);
	}

	return {
		start,
		end,
		days,
		from: start.toISOString().slice(0, 10),
		to: last.toISOString().slice(0, 10),
	};
}
