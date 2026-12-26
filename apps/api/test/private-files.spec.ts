import {
	afterAll,
	afterEach,
	beforeAll,
	describe,
	expect,
	it,
	mock,
} from "bun:test";
import { db } from "@crm/db";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import type { INestApplication, StreamableFile } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AgentQueueService } from "../src/agent/agent-queue.service";
import type { AgentTriggerService } from "../src/agent/agent-trigger.service";
import { ContactsService } from "../src/contacts/contacts.service";
import { ActivityStampService } from "../src/crm/activity-stamp.service";
import { FieldsService } from "../src/fields/fields.service";
import { IncidentsService } from "../src/incidents/incidents.service";
import { InvoicesService } from "../src/invoices/invoices.service";
import { runAsRole } from "../src/permissions/actor";
import { ContractDocumentService } from "../src/rental-contracts/contract-document.service";
import { detectFileType } from "../src/storage/file-type";
import { PrivateFilesController } from "../src/storage/private-files.controller";
import { rejectionOf } from "./rejection";

interface Stored {
	bytes: Buffer;
	contentType: string;
	access: string;
}

const blobs = new Map<string, Stored>();
const puts: { pathname: string; access: string; token?: string }[] = [];
const failingDeletes = new Set<string>();

mock.module("@vercel/blob", () => ({
	put: async (
		pathname: string,
		body: Buffer,
		options: { access: string; contentType: string; token?: string },
	) => {
		puts.push({ pathname, access: options.access, token: options.token });
		blobs.set(pathname, {
			bytes: Buffer.from(body),
			contentType: options.contentType,
			access: options.access,
		});
		return {
			pathname,
			url: `https://store.private.blob.vercel-storage.com/${pathname}`,
		};
	},
	get: async (pathname: string, options: { access: string }) => {
		const found = blobs.get(pathname);
		if (!found || found.access !== options.access) return null;
		return {
			statusCode: 200,
			stream: new Response(new Uint8Array(found.bytes)).body,
			headers: new Headers(),
			blob: { contentType: found.contentType, size: found.bytes.length },
		};
	},
	del: async (pathname: string) => {
		if (failingDeletes.has(pathname))
			throw new Error("BlobServiceNotAvailable");
		blobs.delete(pathname);
	},
	head: async () => null,
}));

const suffix = process.env.TEST_RUN_ID ?? "private-files";
const orgA = `${suffix}-a`;
const orgB = `${suffix}-b`;
const userA = `${suffix}-user-a`;
const userB = `${suffix}-user-b`;

const PNG = Buffer.from([
	0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const PDF = Buffer.from("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n", "latin1");
const SVG = Buffer.from(
	'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
);

const agent = {
	contactCreated: async () => undefined,
} as unknown as AgentTriggerService;
const stamp = new ActivityStampService(db);
const contacts = new ContactsService(
	db,
	agent,
	new AgentQueueService(db),
	stamp,
	new FieldsService(db, agent),
);
const controller = new PrivateFilesController(
	contacts,
	new IncidentsService(db),
	new ContractDocumentService(db),
	new InvoicesService(db),
);
const session = {} as never;

const asA = <T>(fn: () => Promise<T>) =>
	runInTenant(orgA, () => runAsRole("owner", fn));
const asB = <T>(fn: () => Promise<T>) =>
	runInTenant(orgB, () => runAsRole("owner", fn));

let contactId = "";

const clear = async () => {
	await runUnscoped(async () => {
		await db.contact.deleteMany({
			where: { organizationId: { in: [orgA, orgB] } },
		});
	});
	await db.member.deleteMany({ where: { userId: { in: [userA, userB] } } });
	await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
	await db.user.deleteMany({ where: { id: { in: [userA, userB] } } });
};

const file = (buffer: Buffer, mimetype: string, originalname: string) => ({
	buffer,
	mimetype,
	originalname,
});

async function bytesOf(streamable: StreamableFile): Promise<Buffer> {
	const chunks: Buffer[] = [];
	for await (const chunk of streamable.getStream()) {
		chunks.push(Buffer.from(chunk as Uint8Array));
	}
	return Buffer.concat(chunks);
}

function fakeResponse() {
	const headers: Record<string, string> = {};
	return {
		headers,
		setHeader: (name: string, value: string) => {
			headers[name] = value;
			return undefined as never;
		},
	};
}

const PRIVATE = "BLOB_PRIVATE_READ_WRITE_TOKEN";
const PUBLIC = "BLOB_READ_WRITE_TOKEN";
const saved = {
	[PRIVATE]: process.env[PRIVATE],
	[PUBLIC]: process.env[PUBLIC],
};

afterEach(() => {
	for (const [key, value] of Object.entries(saved)) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
});

beforeAll(async () => {
	await clear();
	for (const [org, user] of [
		[orgA, userA],
		[orgB, userB],
	] as const) {
		await db.organization.create({
			data: { id: org, name: org, slug: org, createdAt: new Date() },
		});
		await db.user.create({
			data: { id: user, name: user, email: `${user}@example.test` },
		});
		await db.member.create({
			data: {
				id: `${user}-member`,
				organizationId: org,
				userId: user,
				role: "owner",
				createdAt: new Date(),
			},
		});
	}
	contactId = await runInTenant(orgA, async () => {
		const contact = await db.contact.create({ data: { firstName: "Awa" } });
		return contact.id;
	});
});

afterAll(clear);

describe("file types", () => {
	it("recognises files by their first bytes, not their name", () => {
		expect(detectFileType(PNG)).toBe("image/png");
		expect(detectFileType(PDF)).toBe("application/pdf");
		expect(detectFileType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(
			"image/jpeg",
		);
		expect(
			detectFileType(Buffer.from("RIFF\x00\x00\x00\x00WEBPVP8 ", "latin1")),
		).toBe("image/webp");
		expect(detectFileType(SVG)).toBeNull();
		expect(
			detectFileType(Buffer.from("<html><body>hi</body></html>")),
		).toBeNull();
	});
});

describe("private customer files", () => {
	it("refuses a request without a session", async () => {
		const { AppModule } = await import("../src/app.module");
		const moduleRef = await Test.createTestingModule({
			imports: [AppModule],
		}).compile();
		const app: INestApplication = moduleRef.createNestApplication({
			bodyParser: false,
		});
		await app.init();
		try {
			for (const path of [
				"/api/files/contact-documents/any",
				"/api/files/incident-documents/any",
				"/api/files/contracts/any",
				"/api/files/invoices/any",
			]) {
				const response = await request(app.getHttpServer()).get(path);
				expect(response.status).toBe(401);
			}
		} finally {
			await app.close();
		}
	});

	it("never uploads to the public store when the private one is missing", async () => {
		delete process.env[PRIVATE];
		process.env[PUBLIC] = "vercel_blob_rw_public_test";
		const before = puts.length;

		const result = await asA(() =>
			contacts.uploadDocument(contactId, file(PNG, "image/png", "permis.png"), {
				type: "DRIVERS_LICENSE",
			}),
		);

		expect(result).toEqual({ stored: false, reason: "storage_unavailable" });
		expect(puts.length).toBe(before);
	});

	it("refuses a disguised file", async () => {
		process.env[PRIVATE] = "vercel_blob_rw_private_test";
		const before = puts.length;

		const error = await rejectionOf(
			asA(() =>
				contacts.uploadDocument(
					contactId,
					file(SVG, "image/png", "permis.png"),
					{ type: "DRIVERS_LICENSE" },
				),
			),
		);

		expect((error as { status?: number }).status).toBe(400);
		expect(puts.length).toBe(before);
	});

	it("stores privately and serves the file to a member of the agency", async () => {
		process.env[PRIVATE] = "vercel_blob_rw_private_test";

		const result = await asA(() =>
			contacts.uploadDocument(contactId, file(PNG, "image/png", "permis.png"), {
				type: "DRIVERS_LICENSE",
			}),
		);
		if (!result.stored) throw new Error("Expected the file to be stored.");

		const upload = puts.at(-1);
		expect(upload?.access).toBe("private");
		expect(upload?.token).toBe("vercel_blob_rw_private_test");
		expect(upload?.pathname.startsWith(`contacts/${orgA}/`)).toBe(true);
		expect(JSON.stringify(result.document)).not.toContain("blob.vercel");
		expect(result.document.fileUrl).toBe(
			`/api/files/contact-documents/${result.document.id}`,
		);

		const response = fakeResponse();
		const served = await asA(() =>
			controller.contactDocument(
				result.document.id,
				session,
				response as never,
			),
		);

		expect(await bytesOf(served)).toEqual(PNG);
		expect(served.getHeaders().type).toBe("image/png");
		expect(response.headers["Cache-Control"]).toBe("private, no-store");
		expect(response.headers["X-Content-Type-Options"]).toBe("nosniff");

		const detail = await asA(() => contacts.byId(contactId));
		expect(JSON.stringify(detail.documents)).not.toContain("blob.vercel");
	});

	it("answers 404 to a member of another agency", async () => {
		process.env[PRIVATE] = "vercel_blob_rw_private_test";

		const result = await asA(() =>
			contacts.uploadDocument(
				contactId,
				file(PDF, "application/pdf", "id.pdf"),
				{
					type: "ID_CARD",
				},
			),
		);
		if (!result.stored) throw new Error("Expected the file to be stored.");

		const error = await rejectionOf(
			asB(() =>
				controller.contactDocument(
					result.document.id,
					session,
					fakeResponse() as never,
				),
			),
		);

		expect((error as { status?: number }).status).toBe(404);
	});
});

describe("deleting a customer document", () => {
	const legacyUrl = (name: string) =>
		`https://store.public.blob.vercel-storage.com/${name}`;

	async function documentWithTwoCopies(name: string) {
		const storagePath = `contact-documents/${name}.png`;
		const url = legacyUrl(`${name}.png`);
		blobs.set(storagePath, {
			bytes: PNG,
			contentType: "image/png",
			access: "private",
		});
		blobs.set(url, { bytes: PNG, contentType: "image/png", access: "public" });
		const document = await asA(() =>
			db.contactDocument.create({
				data: {
					organizationId: orgA,
					contactId,
					type: "ID_CARD",
					storagePath,
					url,
					fileName: `${name}.png`,
					contentType: "image/png",
				},
			}),
		);
		return { id: document.id, storagePath, url };
	}

	it("removes both the private copy and the old public copy", async () => {
		process.env[PRIVATE] = "vercel_blob_rw_private_test";
		process.env[PUBLIC] = "vercel_blob_rw_public_test";
		const document = await documentWithTwoCopies("both");

		await asA(() => contacts.deleteDocument(contactId, document.id));

		expect(blobs.has(document.storagePath)).toBe(false);
		expect(blobs.has(document.url)).toBe(false);
		const row = await asA(() =>
			db.contactDocument.findFirst({ where: { id: document.id } }),
		);
		expect(row).toBeNull();
	});

	it("keeps the row and says so when a copy cannot be removed", async () => {
		process.env[PRIVATE] = "vercel_blob_rw_private_test";
		process.env[PUBLIC] = "vercel_blob_rw_public_test";
		const document = await documentWithTwoCopies("stuck");
		failingDeletes.add(document.url);

		const error = await rejectionOf(
			asA(() => contacts.deleteDocument(contactId, document.id)),
		);
		failingDeletes.clear();

		expect((error as { status?: number }).status).toBe(503);
		expect(error.message).toContain("Le document est conservé");
		const row = await asA(() =>
			db.contactDocument.findFirst({ where: { id: document.id } }),
		);
		expect(row?.id).toBe(document.id);
	});

	it("keeps the row when the old public copy cannot be reached without its token", async () => {
		process.env[PRIVATE] = "vercel_blob_rw_private_test";
		delete process.env[PUBLIC];
		const document = await documentWithTwoCopies("no-token");

		const error = await rejectionOf(
			asA(() => contacts.deleteDocument(contactId, document.id)),
		);

		expect((error as { status?: number }).status).toBe(503);
		const row = await asA(() =>
			db.contactDocument.findFirst({ where: { id: document.id } }),
		);
		expect(row?.id).toBe(document.id);
	});
});
