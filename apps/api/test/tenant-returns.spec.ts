import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { db } from "@crm/db";
import { runInTenant, runUnscoped, TENANT_MODELS } from "@crm/db/tenant";

const root = join(import.meta.dir, "../../..");
const sources = [
	"apps/api/src",
	"apps/agent/agent",
	"packages/auth/src",
	"packages/db/src",
];

const delegates = [...TENANT_MODELS].map(
	(model) => model.charAt(0).toLowerCase() + model.slice(1),
);
const unawaited = new RegExp(
	`return\\s+(this\\.db|db|tx)\\.(${delegates.join("|")})\\.`,
);

function walk(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (name === "generated" || name === "node_modules") return [];
		if (statSync(path).isDirectory()) return walk(path);
		return path.endsWith(".ts") ? [path] : [];
	});
}

describe("a query handed back after an await", () => {
	it("is always awaited, so it keeps its organization under Bun", () => {
		const offenders = sources
			.flatMap((dir) => walk(join(root, dir)))
			.filter((file) => unawaited.test(readFileSync(file, "utf8")))
			.map((file) => relative(root, file));

		expect(offenders).toEqual([]);
	});

	it("reads one organization only", async () => {
		const suffix = process.env.TEST_RUN_ID ?? "tenant-returns";
		const organizations = [`${suffix}-a`, `${suffix}-b`];
		const clear = async () => {
			await runUnscoped(async () => {
				await db.contact.deleteMany({
					where: { organizationId: { in: organizations } },
				});
			});
			await db.organization.deleteMany({
				where: { id: { in: organizations } },
			});
		};

		await clear();

		for (const id of organizations) {
			await db.organization.create({
				data: { id, name: id, slug: id, createdAt: new Date() },
			});
			await runInTenant(id, async () => {
				await db.contact.create({ data: { firstName: suffix } });
			});
		}

		const rows = await runInTenant(`${suffix}-a`, async () => {
			await db.contact.count();

			return await db.contact.findMany({
				where: { firstName: suffix },
				select: { organizationId: true },
			});
		});

		await clear();

		expect(rows).toEqual([{ organizationId: `${suffix}-a` }]);
	});
});
