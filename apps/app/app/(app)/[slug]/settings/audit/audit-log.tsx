"use client";

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@crm/ui/components/select";
import { SimpleTableRow } from "@crm/ui/components/simple-table";
import { TableCell } from "@crm/ui/components/table";
import { TablePagination } from "@crm/ui/components/table-pagination";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { TableCard } from "@/components/table-card";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";

const PAGE_SIZE = 25;
const ALL = "all";
const CELL = "px-3 py-2.5 align-top";

const dateTime = new Intl.DateTimeFormat("fr-FR", {
	dateStyle: "short",
	timeStyle: "short",
	timeZone: "Africa/Dakar",
});

function describe(value: unknown): string {
	if (value === null || value === undefined) return "—";
	if (typeof value === "object") return JSON.stringify(value);
	return String(value);
}

function changes(
	before: Record<string, unknown> | null,
	after: Record<string, unknown> | null,
): string {
	const keys = [
		...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]),
	];
	return keys
		.map((key) => {
			const was = before && key in before ? describe(before[key]) : null;
			const now = after && key in after ? describe(after[key]) : null;
			const label = t.audit.champs[key] ?? key;
			if (was !== null && now !== null) return `${label} : ${was} → ${now}`;
			return `${label} : ${now ?? was}`;
		})
		.join(" · ");
}

export function AuditLog() {
	const trpc = useTRPC();
	const [action, setAction] = useState(ALL);
	const [page, setPage] = useState(1);
	const query = useQuery({
		...trpc.audit.list.queryOptions({
			page,
			pageSize: PAGE_SIZE,
			...(action === ALL ? {} : { action: action as never }),
		}),
		placeholderData: (previous) => previous,
	});

	if (query.error) {
		return (
			<p className="text-muted-foreground text-sm">{query.error.message}</p>
		);
	}

	const rows = query.data?.rows ?? [];
	const total = query.data?.total ?? 0;

	return (
		<div className="flex flex-col gap-4">
			<div className="w-64">
				<Select
					value={action}
					onValueChange={(next) => {
						setAction(next);
						setPage(1);
					}}
				>
					<SelectTrigger className="w-full" aria-label={t.audit.action}>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ALL}>{t.audit.toutes}</SelectItem>
						{Object.entries(t.audit.actions).map(([value, label]) => (
							<SelectItem key={value} value={value}>
								{label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<TableCard
				title={t.audit.journal}
				empty={t.audit.aucuneLigne}
				isEmpty={!query.isPending && rows.length === 0}
				columns={[
					{ id: "date", header: t.audit.date },
					{ id: "actor", header: t.audit.auteur },
					{ id: "action", header: t.audit.action },
					{ id: "record", header: t.audit.fiche },
					{ id: "detail", header: t.audit.detail },
				]}
			>
				{rows.map((row) => (
					<SimpleTableRow key={row.id}>
						<TableCell className={`${CELL} whitespace-nowrap tabular-nums`}>
							{dateTime.format(new Date(row.createdAt))}
						</TableCell>
						<TableCell className={CELL}>
							{row.actorName ?? t.audit.systeme}
						</TableCell>
						<TableCell className={CELL}>
							{t.audit.actions[row.action] ?? row.action}
						</TableCell>
						<TableCell className={CELL}>
							<span className="text-muted-foreground">
								{t.audit.types[row.entityType] ?? row.entityType}
							</span>{" "}
							{row.entityLabel}
						</TableCell>
						<TableCell className={`${CELL} text-muted-foreground`}>
							{changes(row.before, row.after)}
						</TableCell>
					</SimpleTableRow>
				))}
			</TableCard>
			{total > PAGE_SIZE ? (
				<TablePagination
					page={page}
					totalPages={Math.ceil(total / PAGE_SIZE)}
					pageSize={PAGE_SIZE}
					total={total}
					onPageChange={setPage}
					loading={query.isFetching}
				/>
			) : null}
		</div>
	);
}
