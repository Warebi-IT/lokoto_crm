import {
	createCipheriv,
	createDecipheriv,
	hkdfSync,
	randomBytes,
} from "node:crypto";

const PREFIX = "enc:v1:";
const INFO = "lokoto-identity-numbers";

function key(secret: string): Buffer {
	return Buffer.from(hkdfSync("sha256", secret, "", INFO, 32));
}

function clean(value: string | undefined): string | null {
	const trimmed = (value ?? "").trim();
	return trimmed === "" ? null : trimmed;
}

export function currentIdentitySecret(): string | null {
	return (
		clean(process.env.IDENTITY_ENCRYPTION_KEY) ??
		clean(process.env.BETTER_AUTH_SECRET)
	);
}

function secretFrom(secret?: string): string | null {
	return secret === undefined ? currentIdentitySecret() : clean(secret);
}

function readableSecrets(secret?: string): string[] {
	if (secret !== undefined) {
		const given = clean(secret);
		return given ? [given] : [];
	}

	return [
		clean(process.env.IDENTITY_ENCRYPTION_KEY),
		clean(process.env.BETTER_AUTH_SECRET),
	].filter(
		(value, index, all): value is string =>
			value !== null && all.indexOf(value) === index,
	);
}

export function isEncryptedIdentity(value: string | null | undefined): boolean {
	return typeof value === "string" && value.startsWith(PREFIX);
}

export function encryptIdentity(
	value: string | null,
	secret?: string,
): string | null {
	if (value === null || value === "" || isEncryptedIdentity(value))
		return value;
	const material = secretFrom(secret);
	if (!material) return value;

	const iv = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", key(material), iv);
	const sealed = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);

	return `${PREFIX}${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${sealed.toString("base64url")}`;
}

export function decryptIdentity(
	value: string | null,
	secret?: string,
): string | null {
	if (!isEncryptedIdentity(value)) return value;

	const [iv, tag, sealed] = (value as string).slice(PREFIX.length).split(".");
	if (!iv || !tag || !sealed) return null;

	for (const material of readableSecrets(secret)) {
		const plain = openWith(material, iv, tag, sealed);
		if (plain !== null) return plain;
	}

	return null;
}

function openWith(
	material: string,
	iv: string,
	tag: string,
	sealed: string,
): string | null {
	try {
		const decipher = createDecipheriv(
			"aes-256-gcm",
			key(material),
			Buffer.from(iv, "base64url"),
		);
		decipher.setAuthTag(Buffer.from(tag, "base64url"));

		return Buffer.concat([
			decipher.update(Buffer.from(sealed, "base64url")),
			decipher.final(),
		]).toString("utf8");
	} catch {
		return null;
	}
}

export function maskIdentity(value: string | null): string | null {
	if (value === null) return null;
	const visible = value.slice(-4);

	return `${"•".repeat(Math.max(value.length - 4, 2))}${visible}`;
}
