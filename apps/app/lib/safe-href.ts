export function safeExternalHref(
	value: string | null | undefined,
): string | null {
	if (!value) return null;

	try {
		const url = new URL(value.trim());
		return url.protocol === "https:" || url.protocol === "http:"
			? url.toString()
			: null;
	} catch {
		return null;
	}
}
