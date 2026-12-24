import { parseAsString } from "nuqs";

export const stayParsers = {
	from: parseAsString.withDefault(""),
	to: parseAsString.withDefault(""),
};
