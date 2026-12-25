"use client";

import ArrowLeft from "@carbon/icons-react/es/ArrowLeft";
import { Avatar, AvatarFallback, AvatarImage } from "@crm/ui/components/avatar";
import { Icon } from "@crm/ui/components/icon";
import { Skeleton } from "@crm/ui/components/skeleton";
import { TablePagination } from "@crm/ui/components/table-pagination";
import { dayInAppZone, formatDay, initialsFromName } from "@crm/ui/lib/format";
import { cn } from "@crm/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { contactName } from "@/components/crm/contact-name";
import { ContactFile } from "@/components/crm/contact-page/contact-file";
import { ListSearch } from "@/components/data-table/list-search";
import { useTableQuery } from "@/components/data-table/use-table-query";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { contactsSearchParams } from "./contacts-search-params";

type Situation = RouterOutputs["contacts"]["situations"][number];

function situationLine(situation: Situation | undefined): {
	text: string;
	late: boolean;
} {
	const s = t.contactPage.situation;
	if (!situation) return { text: s.NONE, late: false };
	const today = dayInAppZone();
	const start = situation.startDate.slice(0, 10);
	const end = situation.endDate.slice(0, 10);
	switch (situation.status) {
		case "LATE":
			return { text: s.LATE(formatDay(end)), late: true };
		case "ACTIVE":
			return end === today
				? { text: s.ACTIVE_TODAY(situation.returnTime), late: false }
				: { text: s.ACTIVE(formatDay(end)), late: false };
		case "DRAFT":
			return { text: s.DRAFT, late: false };
		case "RESERVED":
			return start === today
				? { text: s.RESERVED_TODAY(situation.pickupTime), late: false }
				: { text: s.RESERVED(formatDay(start), formatDay(end)), late: false };
		default:
			return { text: s.COMPLETED(formatDay(end)), late: false };
	}
}

export function ContactsSplit({ selectedId }: { selectedId?: string }) {
	const trpc = useTRPC();
	const workspaceUrl = useWorkspaceUrl();
	const search = useSearchParams().toString();
	const { query, input } = useTableQuery(contactsSearchParams);
	const contacts = useQuery({
		...trpc.contacts.list.queryOptions(input),
		placeholderData: (previous) => previous,
	});
	const rows = contacts.data?.rows ?? [];
	const ids = useMemo(() => rows.map((row) => row.id), [rows]);
	const situations = useQuery({
		...trpc.contacts.situations.queryOptions({ contactIds: ids }),
		enabled: ids.length > 0,
	});
	const byContact = useMemo(
		() => new Map((situations.data ?? []).map((row) => [row.contactId, row])),
		[situations.data],
	);
	const shownId = selectedId ?? rows[0]?.id;
	const total = contacts.data?.total ?? 0;
	const href = (path: string) =>
		workspaceUrl(search ? `${path}?${search}` : path);

	return (
		<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
			<section
				aria-label={t.contactPage.liste}
				className={cn(
					"flex min-w-0 flex-col gap-2 rounded-xl bg-card p-2 md:p-4",
					selectedId && "max-lg:hidden",
				)}
			>
				<ListSearch placeholder={t.contactPage.rechercher} />
				{!contacts.data ? (
					<div className="flex flex-col gap-2 pt-2">
						{[0, 1, 2, 3].map((key) => (
							<Skeleton key={key} className="h-16 rounded-xl" />
						))}
					</div>
				) : rows.length === 0 ? (
					<p className="px-2 py-4 text-muted-foreground">
						{input.q
							? t.contactPage.aucunClient
							: t.contactPage.aucunClientEncore}
					</p>
				) : (
					<ul className="flex flex-col gap-1">
						{rows.map((row) => {
							const name = contactName(row);
							const line = situations.data
								? situationLine(byContact.get(row.id))
								: null;
							const active = row.id === shownId;
							return (
								<li key={row.id}>
									<Link
										href={href(`/contacts/${row.id}`)}
										aria-current={row.id === selectedId ? "page" : undefined}
										className={cn(
											"flex min-h-16 min-w-0 items-center gap-4 rounded-xl px-2 py-2 outline-hidden transition-colors duration-150 hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2 md:px-4",
											active && "lg:bg-panel lg:hover:bg-panel",
										)}
									>
										<Avatar size="xl">
											{row.imageUrl ? (
												<AvatarImage src={row.imageUrl} alt="" />
											) : null}
											<AvatarFallback
												tone={row.id === selectedId ? "primary" : "soft"}
											>
												{initialsFromName(name)}
											</AvatarFallback>
										</Avatar>
										<span className="flex min-w-0 flex-col">
											<span className="truncate font-medium">{name}</span>
											<span
												className={cn(
													"min-h-4 truncate text-muted-foreground text-xs leading-4",
													line?.late && "text-status-error",
												)}
											>
												{line?.text ?? ""}
											</span>
										</span>
									</Link>
								</li>
							);
						})}
					</ul>
				)}
				{total > query.pageSize ? (
					<TablePagination
						page={query.page}
						totalPages={Math.ceil(total / query.pageSize)}
						pageSize={query.pageSize}
						total={total}
						onPageChange={query.setPage}
						loading={contacts.isFetching}
					/>
				) : null}
			</section>
			<div className={cn("min-w-0", !selectedId && "max-lg:hidden")}>
				{selectedId ? (
					<Link
						href={href("/contacts")}
						className="mb-4 inline-flex min-h-12 w-fit items-center gap-2 rounded-full font-medium outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2 lg:hidden"
					>
						<Icon icon={ArrowLeft} className="size-4" />
						{t.contactPage.retourListe}
					</Link>
				) : null}
				{shownId ? (
					<ContactFile key={shownId} contactId={shownId} />
				) : contacts.data ? null : (
					<Skeleton className="h-64 rounded-xl" />
				)}
			</div>
		</div>
	);
}

export function ContactsSummary() {
	const trpc = useTRPC();
	const { input } = useTableQuery(contactsSearchParams);
	const contacts = useQuery({
		...trpc.contacts.list.queryOptions(input),
		placeholderData: (previous) => previous,
	});
	if (!contacts.data) return null;
	return (
		<>
			{t.contactPage.resume(
				contacts.data.total,
				contacts.data.facetCounts?.verification?.UNVERIFIED ?? 0,
			)}
		</>
	);
}
