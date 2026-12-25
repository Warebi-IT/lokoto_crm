const SENEGAL_PREFIX = "221";

export function internationalPhone(
	raw: string | null | undefined,
): string | null {
	const value = (raw ?? "").trim();
	let digits = value.replace(/\D/g, "");
	let international = value.startsWith("+");

	if (!international && digits.startsWith("00")) {
		digits = digits.slice(2);
		international = true;
	}

	if (!international) {
		if (/^[37]\d{8}$/.test(digits)) digits = `${SENEGAL_PREFIX}${digits}`;
		else if (!/^221[37]\d{8}$/.test(digits)) return null;
	}

	return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

export function whatsappLink(raw: string | null | undefined): string | null {
	const digits = internationalPhone(raw);
	return digits ? `https://wa.me/${digits}` : null;
}

export function telLink(raw: string | null | undefined): string | null {
	const digits = internationalPhone(raw);
	if (digits) return `tel:+${digits}`;
	const value = (raw ?? "").replace(/[^\d+]/g, "");
	return value.length >= 6 ? `tel:${value}` : null;
}
