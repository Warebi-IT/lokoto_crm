const SENEGAL_PREFIX = "221";
const SHORTEST_NUMBER = 6;

export function normalizePhone(raw: string | null | undefined): string | null {
	const value = (raw ?? "").trim();
	let digits = value.replace(/\D/g, "");
	let international = value.startsWith("+");

	if (!international && digits.startsWith("00")) {
		digits = digits.slice(2);
		international = true;
	}

	if (digits.length < SHORTEST_NUMBER) return null;
	if (international) return `+${digits}`;
	if (/^[37]\d{8}$/.test(digits)) return `+${SENEGAL_PREFIX}${digits}`;
	if (/^221[37]\d{8}$/.test(digits)) return `+${digits}`;

	return digits;
}
