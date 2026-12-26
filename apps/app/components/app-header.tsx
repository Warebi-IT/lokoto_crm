"use client";

import Asleep from "@carbon/icons-react/es/Asleep";
import Light from "@carbon/icons-react/es/Light";
import Logout from "@carbon/icons-react/es/Logout";
import Search from "@carbon/icons-react/es/Search";
import UserAvatar from "@carbon/icons-react/es/UserAvatar";
import { AGENCY_ROLE_LABEL, agencyRole } from "@crm/auth/permissions";
import { Avatar, AvatarFallback, AvatarImage } from "@crm/ui/components/avatar";
import { Button } from "@crm/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@crm/ui/components/dropdown-menu";
import { Icon } from "@crm/ui/components/icon";
import { LogoLockup } from "@crm/ui/components/logo";
import { Skeleton } from "@crm/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTheme } from "next-themes";
import { parseAsBoolean, useQueryState } from "nuqs";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { signOutAndRedirect } from "@/lib/sign-out";
import { useTRPC } from "@/lib/trpc/client";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { workspaceLabel } from "@/lib/workspace-label";

export type AppUser = { name: string; email: string; image: string | null };

function signOut() {
	signOutAndRedirect().catch(() =>
		toast.error(t.navigation.laDeconnexionAEchoue),
	);
}

export function AppHeader({ user }: { user: AppUser }) {
	const workspaceUrl = useWorkspaceUrl();
	const [, setSearch] = useQueryState("k", parseAsBoolean.withDefault(false));

	return (
		<header className="flex h-16 shrink-0 items-center gap-2 px-4 md:hidden [view-transition-name:app-header]">
			<Link
				href={workspaceUrl()}
				aria-label={t.navigation.accueil}
				className="flex min-w-0 rounded-md outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
			>
				<LogoLockup />
			</Link>

			<div className="ml-auto flex shrink-0 items-center gap-2">
				<Button
					variant="chip"
					size="icon"
					aria-label={t.navigation.rechercher}
					onClick={() => void setSearch(true)}
				>
					<Icon icon={Search} className="size-6" />
				</Button>
				<AccountMenu user={user} align="end">
					<Button
						variant="ink"
						size="icon"
						aria-label={t.navigation.menuDuCompte}
					>
						<span className="font-semibold text-sm">{initials(user.name)}</span>
					</Button>
				</AccountMenu>
			</div>
		</header>
	);
}

export function AppHeaderFallback() {
	return (
		<header
			className="flex h-16 shrink-0 items-center gap-4 px-4 md:hidden [view-transition-name:app-header]"
			aria-busy="true"
		>
			<Skeleton className="h-6 w-28" />
			<span role="status" className="sr-only">
				{t.navigation.chargementDeLEnTete}
			</span>
		</header>
	);
}

export function AccountPanel({ user }: { user: AppUser }) {
	const trpc = useTRPC();
	const workspace = useQuery(trpc.workspace.get.queryOptions());
	const role = agencyRole(workspace.data?.viewerRole);
	const firstName = user.name.split(" ")[0] || user.name;
	const roleName =
		workspace.data?.viewerRole === "owner"
			? t.team.roles.owner
			: role
				? AGENCY_ROLE_LABEL[role]
				: null;
	const detail = roleName
		? `${firstName}, ${roleName.toLowerCase()}`
		: firstName;

	return (
		<AccountMenu user={user} align="start" side="top">
			<button
				type="button"
				aria-label={t.navigation.menuDuCompte}
				className="flex w-full min-w-0 items-center justify-center gap-2 rounded-xl bg-panel p-2 text-left text-panel-foreground outline-hidden transition-colors duration-150 hover:bg-card focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2 xl:justify-start xl:p-4"
			>
				<Avatar className="size-10 shrink-0">
					{user.image && <AvatarImage alt="" src={user.image} />}
					<AvatarFallback tone="ink">{initials(user.name)}</AvatarFallback>
				</Avatar>
				<span className="hidden min-w-0 flex-col xl:flex">
					<span className="truncate font-medium text-sm leading-6">
						{workspaceLabel(workspace.data?.name)}
					</span>
					<span className="truncate text-muted-foreground text-xs leading-4">
						{detail}
					</span>
				</span>
			</button>
		</AccountMenu>
	);
}

function AccountMenu({
	user,
	align,
	side,
	children,
}: {
	user: AppUser;
	align: "start" | "end";
	side?: "top" | "bottom";
	children: ReactNode;
}) {
	const { resolvedTheme, setTheme } = useTheme();
	const isDark = resolvedTheme === "dark";

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
			<DropdownMenuContent align={align} side={side} className="min-w-56">
				<DropdownMenuLabel className="flex items-center gap-2">
					<UserAvatar />
					<span className="min-w-0 truncate">{user.email}</span>
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					onSelect={(event) => {
						event.preventDefault();
						setTheme(isDark ? "light" : "dark");
					}}
				>
					{isDark ? <Light /> : <Asleep />}
					{isDark ? t.navigation.modeClair : t.navigation.modeSombre}
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem onClick={signOut}>
					<Logout />
					{t.navigation.seDeconnecter}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

export function initials(name: string): string {
	return (
		name
			.split(" ")
			.map((part) => part[0])
			.filter(Boolean)
			.slice(0, 2)
			.join("")
			.toUpperCase() || "?"
	);
}
