import { createListSearchParams } from "@/components/data-table/list-search-params";

export const contactsSearchParams = createListSearchParams({
	defaultSort: "situation",
	defaultDir: "asc",
	facetIds: [] as const,
});
