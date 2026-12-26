const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

export function safeReturnPath(
	value: string | null | undefined,
	fallback = "/",
): string {
	if (typeof value !== "string") return fallback;

	const path = value.trim();

	if (!path.startsWith("/")) return fallback;
	if (path.startsWith("//") || path.startsWith("/\\")) return fallback;
	if (path.includes("\\") || SCHEME.test(path.slice(1))) return fallback;
	if (
		[...path].some(
			(char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
		)
	)
		return fallback;

	try {
		const url = new URL(path, "http://lokoto.invalid");
		if (url.origin !== "http://lokoto.invalid") return fallback;
		return `${url.pathname}${url.search}${url.hash}`;
	} catch {
		return fallback;
	}
}

export function isSafeCallbackURL(
	value: unknown,
	appOrigins: readonly string[],
): boolean {
	if (value === undefined || value === null || value === "") return true;
	if (typeof value !== "string") return false;

	if (value.startsWith("/")) return safeReturnPath(value, "") === value;

	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return false;
	}

	if (!appOrigins.includes(url.origin)) return false;

	const path = `${url.pathname}${url.search}${url.hash}`;
	return safeReturnPath(path, "") === path;
}
