import "@crm/env/load";

import { createHash } from "node:crypto";
import { db } from "@crm/db";
import { runUnscoped } from "@crm/db/tenant";
import { detectFileType, extensionFor } from "../src/storage/file-type";
import {
	PRIVATE_STORAGE_VARIABLE,
	privateStorageEnabled,
	putPrivate,
	readLegacyPublic,
	readPrivate,
} from "../src/storage/private-storage";

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const deletePublic = args.has("--delete-public");

type Kind = "contact-document" | "incident-document" | "invoice" | "contract";

interface Legacy {
	kind: Kind;
	id: string;
	organizationId: string;
	url: string;
	storagePath: string | null;
}

interface Tally {
	copied: number;
	alreadyCopied: number;
	unreadable: number;
	refused: number;
	mismatched: number;
	publicDeleted: number;
}

const tally: Tally = {
	copied: 0,
	alreadyCopied: 0,
	unreadable: 0,
	refused: 0,
	mismatched: 0,
	publicDeleted: 0,
};

function digest(bytes: Buffer): string {
	return createHash("sha256").update(bytes).digest("hex");
}

async function legacyRows(): Promise<Legacy[]> {
	const contactDocuments = await db.contactDocument.findMany({
		where: { url: { not: null } },
		select: {
			id: true,
			url: true,
			storagePath: true,
			contact: { select: { organizationId: true } },
		},
	});
	const incidentDocuments = await db.incidentDocument.findMany({
		where: { url: { not: null } },
		select: {
			id: true,
			url: true,
			storagePath: true,
			incident: { select: { organizationId: true } },
		},
	});
	const invoices = await db.invoice.findMany({
		where: { pdfUrl: { not: null } },
		select: { id: true, organizationId: true, pdfUrl: true, pdfPath: true },
	});
	const contracts = await db.rentalContract.findMany({
		where: { contractDocumentUrl: { not: null } },
		select: {
			id: true,
			organizationId: true,
			contractDocumentUrl: true,
			contractDocumentPath: true,
		},
	});

	return [
		...contactDocuments.map((row) => ({
			kind: "contact-document" as const,
			id: row.id,
			organizationId: row.contact.organizationId,
			url: row.url as string,
			storagePath: row.storagePath,
		})),
		...incidentDocuments.map((row) => ({
			kind: "incident-document" as const,
			id: row.id,
			organizationId: row.incident.organizationId,
			url: row.url as string,
			storagePath: row.storagePath,
		})),
		...invoices.map((row) => ({
			kind: "invoice" as const,
			id: row.id,
			organizationId: row.organizationId,
			url: row.pdfUrl as string,
			storagePath: row.pdfPath,
		})),
		...contracts.map((row) => ({
			kind: "contract" as const,
			id: row.id,
			organizationId: row.organizationId,
			url: row.contractDocumentUrl as string,
			storagePath: row.contractDocumentPath,
		})),
	];
}

async function savePath(row: Legacy, path: string): Promise<void> {
	if (row.kind === "contact-document") {
		await db.contactDocument.update({
			where: { id: row.id },
			data: { storagePath: path },
		});
	} else if (row.kind === "incident-document") {
		await db.incidentDocument.update({
			where: { id: row.id },
			data: { storagePath: path },
		});
	} else if (row.kind === "invoice") {
		await db.invoice.update({ where: { id: row.id }, data: { pdfPath: path } });
	} else {
		await db.rentalContract.update({
			where: { id: row.id },
			data: { contractDocumentPath: path },
		});
	}
}

async function forgetPublic(row: Legacy): Promise<void> {
	if (row.kind === "contact-document") {
		await db.contactDocument.update({
			where: { id: row.id },
			data: { url: null },
		});
	} else if (row.kind === "incident-document") {
		await db.incidentDocument.update({
			where: { id: row.id },
			data: { url: null },
		});
	} else if (row.kind === "invoice") {
		await db.invoice.update({ where: { id: row.id }, data: { pdfUrl: null } });
	} else {
		await db.rentalContract.update({
			where: { id: row.id },
			data: { contractDocumentUrl: null },
		});
	}
}

async function verified(path: string, expected: string): Promise<boolean> {
	const copy = await readPrivate(path);
	return copy !== null && digest(copy.bytes) === expected;
}

async function migrate(row: Legacy): Promise<void> {
	const label = `${row.kind} ${row.id}`;
	const original = await readLegacyPublic(row.url);
	if (!original) {
		tally.unreadable += 1;
		console.warn(`unreadable  ${label}`);
		return;
	}

	const type = detectFileType(original.bytes);
	if (!type) {
		tally.refused += 1;
		console.warn(`refused     ${label} (not a JPEG, PNG, WebP or PDF)`);
		return;
	}

	const expected = digest(original.bytes);

	if (row.storagePath && (await verified(row.storagePath, expected))) {
		tally.alreadyCopied += 1;
	} else {
		if (dryRun) {
			console.log(`would copy  ${label}`);
			return;
		}
		const path = await putPrivate(
			`legacy/${row.kind}/${row.organizationId}/${row.id}.${extensionFor(type)}`,
			original.bytes,
			type,
			{ overwrite: true },
		);
		if (!(await verified(path, expected))) {
			tally.mismatched += 1;
			console.warn(`mismatch    ${label}: the copy differs, original kept`);
			return;
		}
		await savePath(row, path);
		tally.copied += 1;
		console.log(`copied      ${label}`);
	}

	if (!deletePublic || dryRun) return;

	const { del } = await import("@vercel/blob");
	await del(row.url, { token: process.env.BLOB_READ_WRITE_TOKEN });
	await forgetPublic(row);
	tally.publicDeleted += 1;
	console.log(`deleted     ${label} (public original)`);
}

async function main(): Promise<void> {
	if (!privateStorageEnabled()) {
		console.error(
			`${PRIVATE_STORAGE_VARIABLE} is not set: nothing was copied.`,
		);
		process.exit(1);
	}
	if (deletePublic && !process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
		console.error(
			"--delete-public needs BLOB_READ_WRITE_TOKEN to remove the originals.",
		);
		process.exit(1);
	}

	const rows = await runUnscoped(legacyRows);
	console.log(
		`${rows.length} public file(s) found${dryRun ? " (dry run)" : ""}${deletePublic ? ", originals will be deleted once the copy is verified" : ""}.`,
	);

	for (const row of rows) {
		try {
			await runUnscoped(() => migrate(row));
		} catch (error) {
			tally.unreadable += 1;
			console.warn(
				`failed      ${row.kind} ${row.id}: ${error instanceof Error ? error.name : "unknown error"}`,
			);
		}
	}

	console.log(JSON.stringify(tally));
	await db.$disconnect();
}

await main();
