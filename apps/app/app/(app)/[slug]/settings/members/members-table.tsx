"use client";

import OverflowMenuHorizontal from "@carbon/icons-react/es/OverflowMenuHorizontal";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@crm/ui/components/alert-dialog";
import { Button } from "@crm/ui/components/button";
import {
	DataTable,
	type DataTableColumn,
	type DataTableFacet,
} from "@crm/ui/components/data-table";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@crm/ui/components/dropdown-menu";
import { Icon } from "@crm/ui/components/icon";
import { PersonAvatar } from "@crm/ui/components/person-avatar";
import { Spinner } from "@crm/ui/components/spinner";
import { Switch } from "@crm/ui/components/switch";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ListSearch } from "@/components/data-table/list-search";
import { useTableQuery } from "@/components/data-table/use-table-query";
import { LocalRelativeTime } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import type { RouterOutputs } from "@/lib/trpc/types";
import { membersSearchParams } from "./members-search-params";

const ROLE_LABEL = {
	owner: t.team.roles.owner,
	admin: t.team.roles.admin,
	member: t.team.roles.member,
} as const;

type Role = keyof typeof ROLE_LABEL;

type MemberRow = RouterOutputs["workspace"]["members"]["rows"][number];

function columns(
	canChangeRoles: boolean,
	researchAgent: boolean,
	onChangeRole: (member: MemberRow, role: Role) => void,
	onToggleAgent: (member: MemberRow, enabled: boolean) => void,
	onRemove: (member: MemberRow) => void,
	pending: boolean,
): DataTableColumn<MemberRow>[] {
	const all: DataTableColumn<MemberRow>[] = [
		{
			id: "name",
			header: t.settings.nom,
			sortable: true,
			hideable: false,
			width: "w-[28%]",
			cell: (row) => (
				<span className="flex min-w-0 items-center gap-2">
					<PersonAvatar
						size="sm"
						src={row.image}
						name={row.name}
						email={row.email}
					/>
					<span className="truncate font-medium">{row.name}</span>
					{row.isViewer ? (
						<span className="text-muted-foreground text-xs">
							{t.settings.vous}
						</span>
					) : null}
				</span>
			),
		},
		{
			id: "email",
			header: t.settings.eMail,
			sortable: true,
			width: "w-[28%]",
			hideBelow: "md",
			cell: (row) => (
				<span className="truncate text-muted-foreground">{row.email}</span>
			),
		},
		{
			id: "role",
			header: t.settings.role,
			sortable: true,
			width: "w-[14%]",
			cell: (row) => (
				<span className="text-muted-foreground">{ROLE_LABEL[row.role]}</span>
			),
		},
		{
			id: "agent",
			header: t.settings.agentDeRecherche,
			width: "w-[14%]",
			cell: (row) => (
				<Switch
					checked={row.agentEnabled}
					disabled={!canChangeRoles || pending}
					onCheckedChange={(enabled) => onToggleAgent(row, enabled)}
					aria-label={t.settings.agentFor(row.name)}
				/>
			),
		},
		{
			id: "joinedAt",
			header: t.settings.arrivee,
			label: t.settings.dateDArrivee,
			sortable: true,
			align: "right",
			width: "w-[14%]",
			hideBelow: "sm",
			cell: (row) => (
				<span className="text-muted-foreground">
					<LocalRelativeTime date={row.joinedAt} />
				</span>
			),
		},
		{
			id: "actions",
			header: <span className="sr-only">{t.settings.actions}</span>,
			label: t.settings.actions,
			hideable: false,
			align: "right",
			width: "w-[6%]",
			cell: (row) =>
				row.assignableRoles.length > 1 || row.removable ? (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="ghost" size="icon" disabled={pending}>
								<Icon icon={OverflowMenuHorizontal} />
								<span className="sr-only">{t.team.actionsPour(row.name)}</span>
							</Button>
						</DropdownMenuTrigger>

						<DropdownMenuContent align="end">
							{row.assignableRoles.length > 1
								? row.assignableRoles.map((role) => (
										<DropdownMenuItem
											key={role}
											data-checked={row.role === role}
											onSelect={() => {
												if (row.role === role) return;
												onChangeRole(row, role);
											}}
										>
											{ROLE_LABEL[role]}
										</DropdownMenuItem>
									))
								: null}
							{row.assignableRoles.length > 1 && row.removable ? (
								<DropdownMenuSeparator />
							) : null}
							{row.removable ? (
								<DropdownMenuItem
									variant="destructive"
									onSelect={() => onRemove(row)}
								>
									{t.team.retirer}
								</DropdownMenuItem>
							) : null}
						</DropdownMenuContent>
					</DropdownMenu>
				) : null,
		},
	];

	return researchAgent ? all : all.filter((column) => column.id !== "agent");
}

export function MembersTable() {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const { query, input } = useTableQuery(membersSearchParams);

	const workspace = useQuery(trpc.workspace.get.queryOptions());
	const members = useQuery({
		...trpc.workspace.members.queryOptions(input),
		placeholderData: (previous) => previous,
	});

	const setRole = useMutation(
		trpc.workspace.setMemberRole.mutationOptions({
			onSuccess: async () => {
				await cache.workspace();
				toast.success(t.settings.roleModifie);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const setAgent = useMutation(
		trpc.workspace.setMemberAgent.mutationOptions({
			onSuccess: async (member) => {
				await cache.workspace();
				toast.success(
					member.agentEnabled
						? t.settings.agentDeRechercheActive
						: t.settings.agentDeRechercheDesactive,
				);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const [removing, setRemoving] = useState<MemberRow | null>(null);

	const remove = useMutation(
		trpc.team.remove.mutationOptions({
			onSuccess: async () => {
				setRemoving(null);
				await cache.workspace();
				toast.success(t.team.retire);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const facetCounts = members.data?.facetCounts;

	const facets: DataTableFacet[] = [
		{
			id: "role",
			label: t.settings.role,
			options: (Object.keys(ROLE_LABEL) as Role[]).flatMap((role) =>
				(facetCounts?.role?.[role] ?? 0) > 0
					? [{ value: role, label: ROLE_LABEL[role] }]
					: [],
			),
		},
	];

	return (
		<>
			<AlertDialog
				open={removing !== null}
				onOpenChange={(open) => {
					if (!open) setRemoving(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t.team.retirerTitre(removing?.name ?? "")}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{t.team.retirerAide}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t.team.annuler}</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={remove.isPending}
							onClick={(event) => {
								event.preventDefault();
								if (removing) remove.mutate({ memberId: removing.id });
							}}
						>
							{remove.isPending ? <Spinner data-icon="inline-start" /> : null}
							{t.team.retirer}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
			<DataTable
				query={query}
				search={<ListSearch placeholder={t.settings.rechercherParNomOuEMail} />}
				columns={columns(
					workspace.data?.canChangeRoles ?? false,
					workspace.data?.researchAgent ?? false,
					(member, role) => setRole.mutate({ memberId: member.id, role }),
					(member, enabled) =>
						setAgent.mutate({ memberId: member.id, enabled }),
					setRemoving,
					setRole.isPending || setAgent.isPending || remove.isPending,
				)}
				rows={members.data?.rows ?? []}
				total={members.data?.total ?? 0}
				facetCounts={facetCounts}
				facets={facets}
				getRowId={(row) => row.id}
				loading={members.isFetching}
				empty={t.settings.personneNeCorrespondACetteVue}
			/>
		</>
	);
}
