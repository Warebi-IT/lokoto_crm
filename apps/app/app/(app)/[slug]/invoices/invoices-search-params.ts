import { createListSearchParams } from "@/components/data-table/list-search-params";

export const invoicesSearchParams = createListSearchParams({
	defaultSort: "createdAt",
	defaultDir: "desc",
	facetIds: ["status", "contact", "period"] as const,
});
