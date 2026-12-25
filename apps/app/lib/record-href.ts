import { workspaceUrl } from "@/lib/workspace-url";

export function recordHref(
	slug: string,
	list: "/contacts" | "/vehicles" | "/rental-contracts",
	kind: "contact" | "vehicle" | "rentalContract",
	id: string,
): string {
	if (kind === "rentalContract" || kind === "vehicle" || kind === "contact") {
		return workspaceUrl(slug, `${list}/${encodeURIComponent(id)}`);
	}
	const query = new URLSearchParams({ record: `${kind}:${id}` });

	return `${workspaceUrl(slug, list)}?${query}`;
}
