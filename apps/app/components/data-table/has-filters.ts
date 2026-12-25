export function hasFilters(
	filters: Record<string, string>,
	q: string | undefined,
): boolean {
	return (
		(q ?? "").trim() !== "" ||
		Object.values(filters).some((value) => value !== "" && value !== "all")
	);
}
