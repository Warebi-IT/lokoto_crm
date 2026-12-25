import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const APP = resolve(import.meta.dir, "..");
const UI = resolve(APP, "../../packages/ui/src");
const EXCLUDED = new Set([
	"node_modules",
	".next",
	"generated",
	"landing",
	"agent-builder",
	"brand-logos",
	"test",
]);

const PROPERTIES = [
	"p",
	"px",
	"py",
	"pt",
	"pb",
	"pl",
	"pr",
	"ps",
	"pe",
	"m",
	"mx",
	"my",
	"mt",
	"mb",
	"ml",
	"mr",
	"ms",
	"me",
	"gap",
	"gap-x",
	"gap-y",
	"space-x",
	"space-y",
].join("|");

const CLASS = new RegExp(
	`(?:^|[\\s"'\`:{(])!?-?(?:${PROPERTIES})-(\\d+(?:\\.\\d)?|\\[[^\\]\\s]+\\]|\\([^)\\s]+\\))(?=[\\s"'\`)}!]|$)`,
	"g",
);

function sources(directory: string, found: string[] = []): string[] {
	for (const name of readdirSync(directory)) {
		if (EXCLUDED.has(name)) continue;
		const path = join(directory, name);
		if (statSync(path).isDirectory()) sources(path, found);
		else if (/\.(tsx|ts)$/.test(name)) found.push(path);
	}
	return found;
}

function onGrid(value: string): boolean {
	if (value === "0" || value === "px" || value === "1") return true;
	if (!/^\d+$/.test(value)) return false;
	return Number(value) % 2 === 0;
}

function offGrid(root: string): string[] {
	const problems: string[] = [];
	for (const file of sources(root)) {
		const lines = readFileSync(file, "utf8").split("\n");
		lines.forEach((line, index) => {
			for (const match of line.matchAll(CLASS)) {
				const value = match[1] ?? "";
				if (!onGrid(value)) {
					problems.push(
						`${relative(root, file)}:${index + 1} ${match[0].trim()}`,
					);
				}
			}
		});
	}
	return problems;
}

describe("the 8 px spacing grid", () => {
	it("accepts the allowed suffixes and refuses the others", () => {
		expect(["0", "px", "1", "2", "4", "6", "8", "12", "16"].every(onGrid)).toBe(
			true,
		);
		expect(
			["0.5", "1.5", "2.5", "3", "3.5", "5", "7", "9", "11", "[3px]"].some(
				onGrid,
			),
		).toBe(false);
	});

	it("keeps packages/ui on the grid", () => {
		expect(offGrid(UI)).toEqual([]);
	});

	it("keeps apps/app on the grid", () => {
		expect(offGrid(APP)).toEqual([]);
	});
});
