export function invoiceTone(status: string) {
	if (status === "PAID") return "success" as const;
	if (status === "ISSUED") return "info" as const;
	if (status === "CANCELLED") return "error" as const;
	return "neutral" as const;
}
