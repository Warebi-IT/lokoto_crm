import type { Db } from "@crm/db";
import {
	decryptIdentity,
	encryptIdentity,
	isEncryptedIdentity,
} from "@crm/db/identity-crypto";
import { withDeleted } from "@crm/db/soft-delete";
import { runUnscoped } from "@crm/db/tenant";

const BATCH = 200;

export async function sealIdentityNumbers(
	db: Db,
	secrets: { current: string; previous?: string },
): Promise<{ sealed: number; unreadable: number }> {
	let sealed = 0;
	let unreadable = 0;
	let cursor: string | undefined;

	for (;;) {
		const rows = await runUnscoped(() =>
			withDeleted(() =>
				db.contact.findMany({
					where: {
						OR: [
							{ identityDocumentNumber: { not: null } },
							{ licenseNumber: { not: null } },
						],
					},
					select: {
						id: true,
						identityDocumentNumber: true,
						licenseNumber: true,
					},
					orderBy: { id: "asc" },
					take: BATCH,
					...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
				}),
			),
		);
		if (rows.length === 0) break;
		cursor = rows.at(-1)?.id;

		for (const row of rows) {
			const next = {
				identityDocumentNumber: reseal(row.identityDocumentNumber, secrets),
				licenseNumber: reseal(row.licenseNumber, secrets),
			};
			if (
				next.identityDocumentNumber === undefined ||
				next.licenseNumber === undefined
			) {
				unreadable += 1;
				continue;
			}
			if (
				next.identityDocumentNumber === row.identityDocumentNumber &&
				next.licenseNumber === row.licenseNumber
			) {
				continue;
			}
			await runUnscoped(() =>
				withDeleted(() =>
					db.contact.update({ where: { id: row.id }, data: next }),
				),
			);
			sealed += 1;
		}
	}

	return { sealed, unreadable };
}

function reseal(
	value: string | null,
	secrets: { current: string; previous?: string },
): string | null | undefined {
	if (value === null) return null;
	if (!isEncryptedIdentity(value))
		return encryptIdentity(value, secrets.current);
	if (decryptIdentity(value, secrets.current) !== null) return value;
	if (!secrets.previous) return undefined;
	const plain = decryptIdentity(value, secrets.previous);
	return plain === null ? undefined : encryptIdentity(plain, secrets.current);
}
