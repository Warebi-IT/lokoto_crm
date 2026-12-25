export const PRODUCT_NAME = "Lokoto";

const UNNAMED = "CRM";

export function workspaceLabel(name: string | undefined): string {
	const trimmed = name?.trim();

	if (!trimmed || trimmed === UNNAMED) return PRODUCT_NAME;

	return trimmed;
}
