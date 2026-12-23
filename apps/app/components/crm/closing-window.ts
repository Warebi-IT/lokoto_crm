import { t } from "@/lib/i18n";
export const CLOSING_OPTIONS = [
	{ value: "overdue", label: t.common.enRetard },
	{ value: "this-month", label: t.common.seTermineCeMoisCi },
	{ value: "next-month", label: t.common.seTermineLeMoisProchain },
	{ value: "later", label: t.common.plusTard },
	{ value: "none", label: t.common.sansDate },
] as const;
