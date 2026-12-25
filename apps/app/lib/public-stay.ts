export function stayInput(
	from: string,
	to: string,
): { from: string; to: string } | Record<string, never> {
	return from !== "" && to !== "" && from < to ? { from, to } : {};
}
