"use client";

import { Button } from "@crm/ui/components/button";
import { SimpleTableRow } from "@crm/ui/components/simple-table";
import { TableCell } from "@crm/ui/components/table";
import { TablePagination } from "@crm/ui/components/table-pagination";
import { Tabs, TabsList, TabsTrigger } from "@crm/ui/components/tabs";
import { formatDay } from "@crm/ui/lib/format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { TableCard } from "@/components/table-card";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";

const PAGE_SIZE = 25;
const CELL = "px-3 py-2.5";
const KINDS = [
	["vehicle", t.audit.vehicules],
	["contact", t.audit.clients],
	["rentalContract", t.audit.contrats],
] as const;

type Kind = (typeof KINDS)[number][0];

export function TrashList() {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const [kind, setKind] = useState<Kind>("vehicle");
	const [page, setPage] = useState(1);
	const query = useQuery({
		...trpc.trash.list.queryOptions({ kind, page, pageSize: PAGE_SIZE }),
		placeholderData: (previous) => previous,
	});
	const restore = useMutation(
		trpc.trash.restore.mutationOptions({
			onSuccess: async () => {
				toast.success(t.audit.restaure);
				await queryClient.invalidateQueries();
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	if (query.error) {
		return (
			<p className="text-muted-foreground text-sm">{query.error.message}</p>
		);
	}

	const rows = query.data?.rows ?? [];
	const total = query.data?.total ?? 0;
	const title = KINDS.find(([value]) => value === kind)?.[1] ?? "";

	return (
		<div className="flex flex-col gap-4">
			<Tabs
				value={kind}
				onValueChange={(next) => {
					setKind(next as Kind);
					setPage(1);
				}}
			>
				<TabsList>
					{KINDS.map(([value, label]) => (
						<TabsTrigger key={value} value={value}>
							{label}
						</TabsTrigger>
					))}
				</TabsList>
			</Tabs>
			<TableCard
				title={title}
				empty={t.audit.corbeilleVide}
				isEmpty={!query.isPending && rows.length === 0}
				columns={[
					{ id: "label", header: t.audit.fiche },
					{ id: "deletedAt", header: t.audit.supprimeLe },
					{ id: "restore", header: "", align: "right" },
				]}
			>
				{rows.map((row) => (
					<SimpleTableRow key={row.id}>
						<TableCell className={`${CELL} font-medium`}>
							{row.label}
							{row.detail ? (
								<span className="font-normal text-muted-foreground">
									{" "}
									· {row.detail}
								</span>
							) : null}
						</TableCell>
						<TableCell className={`${CELL} tabular-nums`}>
							{formatDay(row.deletedAt.slice(0, 10))}
						</TableCell>
						<TableCell className={`${CELL} text-right`}>
							<Button
								variant="outline"
								size="sm"
								disabled={restore.isPending}
								onClick={() => restore.mutate({ kind, id: row.id })}
							>
								{t.audit.restaurer}
							</Button>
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
