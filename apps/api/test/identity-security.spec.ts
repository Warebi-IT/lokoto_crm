import { afterAll, beforeAll, describe, expect, it, spyOn } from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import {
	DOCUMENT_LINK_TTL_MS,
	documentLink,
	verifyDocumentLink,
} from "../src/contacts/document-links";
import { recette } from "./recette/fixture";
import { rejectionOf } from "./rejection";

const r = recette("pieces");

beforeAll(r.setup);
afterAll(r.clear);

const NUMBER = "1777666555444";
const LICENSE = "SN-PERMIS-98765";

async function captureOutput(fn: () => Promise<unknown>): Promise<string> {
	const chunks: string[] = [];
	const out = spyOn(process.stdout, "write").mockImplementation((chunk) => {
		chunks.push(String(chunk));
		return true;
	});
	const err = spyOn(process.stderr, "write").mockImplementation((chunk) => {
		chunks.push(String(chunk));
		return true;
	});
	try {
		await fn();
	} finally {
		out.mockRestore();
		err.mockRestore();
	}
	return chunks.join("");
}

describe("les numéros de pièce", () => {
	it("sont chiffrés en base, masqués à l’affichage et dévoilés au seul gérant", async () => {
		const client = await r.renter();
		const output = await captureOutput(() =>
			r.asEmployeeA(() =>
				r.contacts.update(client.id, {
					identityDocumentNumber: NUMBER,
					licenseNumber: LICENSE,
				}),
			),
		);

		const stored = await runInTenant(r.orgA, () =>
			db.contact.findUniqueOrThrow({
				where: { id: client.id },
				select: { identityDocumentNumber: true, licenseNumber: true },
			}),
		);
		expect(stored.identityDocumentNumber).toStartWith("enc:v1:");
		expect(stored.licenseNumber).toStartWith("enc:v1:");
		expect(JSON.stringify(stored)).not.toContain(NUMBER);

		const shown = await r.asEmployeeA(() => r.contacts.byId(client.id));
		expect(shown.identityDocumentNumber).toEndWith("5444");
		expect(shown.identityDocumentNumber).not.toContain(NUMBER);

		expect(
			await rejectionOf(
				r.asEmployeeA(() => r.contacts.revealIdentity(client.id)),
			),
		).toBeInstanceOf(ForbiddenException);
		expect(
			await r.asManagerA(() => r.contacts.revealIdentity(client.id)),
		).toEqual({
			identityDocumentNumber: NUMBER,
			licenseNumber: LICENSE,
		});
		expect(output).not.toContain(NUMBER);
		expect(output).not.toContain(LICENSE);
	});

	it("ne déverrouillent pas la fiche si on renvoie le même numéro", async () => {
		const client = await r.renter();
		await r.asEmployeeA(() =>
			r.contacts.update(client.id, { identityDocumentNumber: NUMBER }),
		);
		await runInTenant(r.orgA, () =>
			db.contact.update({
				where: { id: client.id },
				data: { verification: "VERIFIED" },
			}),
		);
		await r.asEmployeeA(() =>
			r.contacts.update(client.id, { identityDocumentNumber: NUMBER }),
		);

		const after = await r.asEmployeeA(() => r.contacts.byId(client.id));
		expect(after.verification).toBe("VERIFIED");
	});
});

describe("les fichiers des pièces", () => {
	it("s’ouvrent par un lien signé, lié à la personne et valable 5 minutes", () => {
		const now = Date.now();
		const { url } = documentLink("doc-1", "user-1", "secret", now);
		const query = new URL(url, "http://x").searchParams;
		const expires = query.get("expires") ?? "";
		const signature = query.get("signature") ?? "";

		expect(url).not.toContain("blob.vercel-storage.com");
		expect(
			verifyDocumentLink("doc-1", "user-1", expires, signature, "secret", now),
		).toBe(true);
		expect(
			verifyDocumentLink("doc-1", "user-2", expires, signature, "secret", now),
		).toBe(false);
		expect(
			verifyDocumentLink("doc-2", "user-1", expires, signature, "secret", now),
		).toBe(false);
		expect(
			verifyDocumentLink(
				"doc-1",
				"user-1",
				expires,
				signature,
				"secret",
				now + DOCUMENT_LINK_TTL_MS + 1,
			),
		).toBe(false);
		expect(
			verifyDocumentLink(
				"doc-1",
				"user-1",
				String(now + DOCUMENT_LINK_TTL_MS * 10),
				signature,
				"secret",
				now,
			),
		).toBe(false);
	});

	it("restent invisibles pour une autre agence et ne donnent jamais leur adresse de stockage", async () => {
		const client = await r.renter();
		const document = await r.asManagerA(() =>
			db.contactDocument.create({
				data: {
					contactId: client.id,
					type: "ID_CARD",
					url: "https://store.private.blob.vercel-storage.com/cni.jpg",
				},
				select: { id: true, organizationId: true },
			}),
		);
		expect(document.organizationId).toBe(r.orgA);

		expect(
			await rejectionOf(
				r.asManagerB(() => r.contacts.documentLink(document.id, r.managerB)),
			),
		).toBeInstanceOf(NotFoundException);
		expect(
			await rejectionOf(
				r.asManagerB(() => r.contacts.openDocument(document.id)),
			),
		).toBeInstanceOf(NotFoundException);
		expect(await runInTenant(r.orgB, () => db.contactDocument.count())).toBe(0);

		const link = await r.asEmployeeA(() =>
			r.contacts.documentLink(document.id, r.employeeA),
		);
		expect(link.url).toStartWith(`/api/contact-documents/${document.id}/file?`);
		const shown = await r.asEmployeeA(() => r.contacts.byId(client.id));
		expect(JSON.stringify(shown.documents)).not.toContain(
			"blob.vercel-storage.com",
		);
	});
});

describe("l’anonymisation", () => {
	it("efface l’identité, garde contrats et factures, et s’inscrit au journal", async () => {
		const { id, contactId } = await r.book();
		await r.depart(id);
		await r.giveBack(id);
		await r.asEmployeeA(() =>
			r.contacts.update(contactId, {
				identityDocumentNumber: NUMBER,
				email: "awa@example.test",
			}),
		);
		await r.asManagerA(() =>
			db.contactDocument.create({
				data: {
					contactId,
					type: "ID_CARD",
					url: "https://x.private.blob.vercel-storage.com/a.jpg",
				},
			}),
		);

		expect(
			await rejectionOf(r.asEmployeeA(() => r.contacts.anonymize(contactId))),
		).toBeInstanceOf(ForbiddenException);
		await r.asManagerA(() => r.contacts.anonymize(contactId));

		const contact = await runInTenant(r.orgA, () =>
			db.contact.findUniqueOrThrow({
				where: { id: contactId },
				select: {
					firstName: true,
					lastName: true,
					phone: true,
					email: true,
					identityDocumentNumber: true,
					licenseNumber: true,
					anonymizedAt: true,
					_count: { select: { documents: true, rentalContracts: true } },
				},
			}),
		);
		expect(contact.firstName).toBe("Client anonymisé");
		expect([
			contact.lastName,
			contact.phone,
			contact.email,
			contact.identityDocumentNumber,
			contact.licenseNumber,
		]).toEqual([null, null, null, null, null]);
		expect(contact.anonymizedAt).not.toBeNull();
		expect(contact._count).toEqual({ documents: 0, rentalContracts: 1 });

		const logged = await runUnscoped(() =>
			db.auditLog.count({
				where: { entityId: contactId, action: "CLIENT_ANONYMIZED" },
			}),
		);
		expect(logged).toBe(1);
	});
});
