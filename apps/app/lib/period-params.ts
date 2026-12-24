import { parseAsString, parseAsStringLiteral } from "nuqs";

export const PERIODS = ["today", "week", "month", "custom"] as const;

export type PeriodPreset = (typeof PERIODS)[number];

export const periodParsers = {
	period: parseAsStringLiteral(PERIODS).withDefault("month"),
	from: parseAsString.withDefault(""),
	to: parseAsString.withDefault(""),
};
