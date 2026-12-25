"use client";

import CalendarHeatMap from "@carbon/icons-react/es/CalendarHeatMap";
import type { CarbonIconType } from "@carbon/icons-react/es/CarbonIcon";
import CarFront from "@carbon/icons-react/es/CarFront";
import Chat from "@carbon/icons-react/es/Chat";
import Currency from "@carbon/icons-react/es/Currency";
import DocumentSigned from "@carbon/icons-react/es/DocumentSigned";
import EventSchedule from "@carbon/icons-react/es/EventSchedule";
import Home from "@carbon/icons-react/es/Home";
import OverflowMenuHorizontal from "@carbon/icons-react/es/OverflowMenuHorizontal";
import Receipt from "@carbon/icons-react/es/Receipt";
import Settings from "@carbon/icons-react/es/Settings";
import UserMultiple from "@carbon/icons-react/es/UserMultiple";
import type { Permission } from "@crm/auth/permissions";
import { Icon } from "@crm/ui/components/icon";
import { Logo, LogoLockup } from "@crm/ui/components/logo";
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
} from "@crm/ui/components/sheet";
import { cn } from "@crm/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useMemo } from "react";
import { AgentBuilderSidebar } from "@/components/agent-builder/agent-builder-sidebar";
import { usePrefetchSection } from "@/components/crm/section-prefetch";
import { useMobileNav } from "@/components/mobile-nav";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { usePermission } from "@/lib/use-permission";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";

type RailItem = {
	key: string;
	title: string;
	href: string;
	icon: CarbonIconType;
	match: "exact" | "prefix";
	related?: string[];
	permission?: Permission;
	bottomBar?: boolean;
};

const GROUPS: RailItem[][] = [
	[
		{
			key: "home",
			title: t.navigation.accueil,
			href: "/",
			icon: Home,
			match: "exact",
			bottomBar: true,
		},
	],
	[
		{
			key: "contracts",
			title: t.navigation.contrats,
			href: "/rental-contracts",
			icon: DocumentSigned,
			match: "prefix",
			bottomBar: true,
		},
		{
			key: "planning",
			title: t.navigation.planning,
			href: "/planning",
			icon: CalendarHeatMap,
			match: "prefix",
			bottomBar: true,
		},
		{
			key: "availability",
			title: t.navigation.disponibilite,
			href: "/availability",
			icon: EventSchedule,
			match: "prefix",
		},
	],
	[
		{
			key: "fleet",
			title: t.navigation.vehicules,
			href: "/vehicles",
			icon: CarFront,
			match: "prefix",
			bottomBar: true,
		},
		{
			key: "clients",
			title: t.navigation.clients,
			href: "/contacts",
			icon: UserMultiple,
			match: "prefix",
		},
	],
	[
		{
			key: "invoices",
			title: t.billing.factures,
			href: "/invoices",
			icon: Receipt,
			match: "prefix",
		},
		{
			key: "finance",
			title: t.navigation.finance,
			href: "/finance",
			icon: Currency,
			match: "prefix",
			permission: "revenue.view",
		},
	],
	[
		{
			key: "chat",
			title: t.navigation.chat,
			href: "/chat",
			icon: Chat,
			match: "prefix",
			related: ["/agents"],
		},
		{
			key: "settings",
			title: t.navigation.parametres,
			href: "/settings",
			icon: Settings,
			match: "prefix",
		},
	],
];

type ResolvedItem = RailItem & { section: string };

function isActive(item: RailItem, pathname: string): boolean {
	return (
		pathname === item.href ||
		(item.match === "prefix" && pathname.startsWith(item.href)) ||
		Boolean(item.related?.some((prefix) => pathname.startsWith(prefix)))
	);
}

function usePendingCount(): number {
	const trpc = useTRPC();
	const pending = useQuery({
		...trpc.rentalContracts.pending.queryOptions(),
		staleTime: 60_000,
	});
	return pending.data?.count ?? 0;
}

function useRailGroups(): ResolvedItem[][] {
	const workspaceUrl = useWorkspaceUrl();
	const seesRevenue = usePermission("revenue.view");

	return useMemo(
		() =>
			GROUPS.map((group) =>
				group
					.filter((item) => !item.permission || seesRevenue)
					.map((item) => ({
						...item,
						section: item.href,
						href: workspaceUrl(item.href),
						related: item.related?.map((path) => workspaceUrl(path)),
					})),
			).filter((group) => group.length > 0),
		[workspaceUrl, seesRevenue],
	);
}

function CountBadge({
	count,
	className,
}: {
	count: number;
	className?: string;
}) {
	if (count <= 0) return null;
	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-sidebar-primary px-1 font-numeric font-semibold text-sidebar-primary-foreground text-xs leading-4",
				className,
			)}
		>
			{count > 99 ? "99+" : count}
		</span>
	);
}

function countLabel(item: ResolvedItem, count: number) {
	return count > 0
		? `${item.title}, ${t.navigation.demandesATraiter(count)}`
		: undefined;
}

function RailLink({
	item,
	active,
	count,
	onPrefetch,
}: {
	item: ResolvedItem;
	active: boolean;
	count: number;
	onPrefetch: () => void;
}) {
	return (
		<Link
			href={item.href}
			prefetch
			onMouseEnter={onPrefetch}
			onFocus={onPrefetch}
			aria-current={active ? "page" : undefined}
			aria-label={countLabel(item, count)}
			transitionTypes={["nav-lateral"]}
			className={cn(
				"relative flex min-h-16 w-full shrink-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-sidebar-foreground outline-none transition-colors duration-150 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring focus-visible:outline-offset-2",
				"xl:min-h-10 xl:flex-row xl:justify-start xl:gap-4 xl:px-4",
				active && "bg-sidebar-accent text-sidebar-accent-foreground",
			)}
		>
			{active ? (
				<span
					aria-hidden="true"
					className="absolute inset-y-2 left-0 w-1 rounded-full bg-sidebar-indicator"
				/>
			) : null}
			<span className="relative flex">
				<Icon
					icon={item.icon}
					className={cn("size-6 xl:size-4", active && "text-sidebar-primary")}
				/>
				<CountBadge
					count={count}
					className="absolute -top-2 -right-4 xl:hidden"
				/>
			</span>
			<span className="max-w-full truncate text-center text-xs leading-4 xl:flex-1 xl:text-left xl:text-sm xl:leading-6">
				{item.title}
			</span>
			<CountBadge count={count} className="hidden xl:inline-flex" />
		</Link>
	);
}

const BOTTOM_ITEM =
	"relative flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-sidebar-foreground outline-none focus-visible:outline-2 focus-visible:outline-sidebar-ring focus-visible:-outline-offset-2";

function BottomIndicator() {
	return (
		<span
			aria-hidden="true"
			className="absolute inset-x-4 top-0 h-1 rounded-full bg-sidebar-indicator"
		/>
	);
}

function BottomLink({
	item,
	active,
	count,
	onPrefetch,
}: {
	item: ResolvedItem;
	active: boolean;
	count: number;
	onPrefetch: () => void;
}) {
	return (
		<Link
			href={item.href}
			prefetch
			onFocus={onPrefetch}
			aria-current={active ? "page" : undefined}
			aria-label={countLabel(item, count)}
			className={cn(
				BOTTOM_ITEM,
				active && "bg-sidebar-accent text-sidebar-accent-foreground",
			)}
		>
			{active ? <BottomIndicator /> : null}
			<span className="relative flex">
				<Icon
					icon={item.icon}
					className={cn("size-6", active && "text-sidebar-primary")}
				/>
				<CountBadge count={count} className="absolute -top-2 -right-4" />
			</span>
			<span className="max-w-full truncate text-xs leading-4">
				{item.title}
			</span>
		</Link>
	);
}

function MoreLink({
	item,
	active,
	onNavigate,
}: {
	item: ResolvedItem;
	active: boolean;
	onNavigate: () => void;
}) {
	return (
		<Link
			href={item.href}
			aria-current={active ? "page" : undefined}
			onClick={onNavigate}
			className={cn(
				"flex h-12 items-center gap-4 rounded-md px-4 text-foreground text-sm outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
				active && "bg-muted font-medium",
			)}
		>
			<Icon
				icon={item.icon}
				className={cn("size-6", active && "text-primary-text")}
			/>
			{item.title}
		</Link>
	);
}

function RailFrame({ children }: { children: React.ReactNode }) {
	return (
		<nav
			aria-label={t.navigation.navigationPrincipale}
			className="hidden w-20 shrink-0 flex-col gap-1 overflow-y-auto bg-sidebar px-2 py-4 md:flex xl:w-60 xl:px-4 [view-transition-name:app-rail]"
		>
			{children}
		</nav>
	);
}

function RailBrand() {
	return (
		<div className="mb-4 flex h-8 shrink-0 items-center justify-center xl:justify-start xl:px-4">
			<Logo className="size-8 xl:hidden" />
			<LogoLockup tone="rail" className="hidden xl:inline-flex" />
		</div>
	);
}

export function AppIconRailFallback() {
	return (
		<RailFrame>
			<RailBrand />
			<span role="status" className="sr-only">
				{t.navigation.chargementDeLaPage}
			</span>
		</RailFrame>
	);
}

export function AppIconRail() {
	const pathname = usePathname();
	const { open, setOpen } = useMobileNav();
	const prefetchSection = usePrefetchSection();
	const groups = useRailGroups();
	const pending = usePendingCount();
	const items = groups.flat();
	const countFor = (item: ResolvedItem) =>
		item.key === "contracts" ? pending : 0;
	const bottom = items.filter((item) => item.bottomBar);
	const more = items.filter((item) => !item.bottomBar);
	const moreActive = more.some((item) => isActive(item, pathname));
	const inChat = items.some(
		(item) => item.key === "chat" && isActive(item, pathname),
	);

	return (
		<>
			<RailFrame>
				<RailBrand />
				{groups.map((group, index) => (
					<Fragment key={group[0]?.key ?? index}>
						{index > 0 ? (
							<div
								aria-hidden="true"
								className="mx-2 my-2 h-px shrink-0 bg-sidebar-border"
							/>
						) : null}
						{group.map((item) => (
							<RailLink
								key={item.key}
								item={item}
								active={isActive(item, pathname)}
								count={countFor(item)}
								onPrefetch={() => prefetchSection(item.section)}
							/>
						))}
					</Fragment>
				))}
			</RailFrame>

			<nav
				aria-label={t.navigation.navigationPrincipale}
				className="fixed inset-x-0 bottom-0 z-40 flex bg-sidebar pb-safe md:hidden"
			>
				{bottom.map((item) => (
					<BottomLink
						key={item.key}
						item={item}
						active={isActive(item, pathname)}
						count={countFor(item)}
						onPrefetch={() => prefetchSection(item.section)}
					/>
				))}
				<button
					type="button"
					aria-haspopup="dialog"
					aria-expanded={open}
					onClick={() => setOpen(true)}
					className={cn(
						BOTTOM_ITEM,
						moreActive && "bg-sidebar-accent text-sidebar-accent-foreground",
					)}
				>
					{moreActive ? <BottomIndicator /> : null}
					<Icon
						icon={OverflowMenuHorizontal}
						className={cn("size-6", moreActive && "text-sidebar-primary")}
					/>
					<span className="text-xs leading-4">{t.navigation.plus}</span>
				</button>
			</nav>

			<Sheet open={open} onOpenChange={setOpen}>
				<SheetContent
					side="bottom"
					className="max-h-[85svh] gap-0 overflow-y-auto pb-safe"
				>
					<SheetHeader>
						<SheetTitle>{t.navigation.autresRubriques}</SheetTitle>
					</SheetHeader>
					<nav
						aria-label={t.navigation.autresRubriques}
						className="flex flex-col gap-1 px-2 pb-4"
					>
						{more.map((item) => (
							<MoreLink
								key={item.key}
								item={item}
								active={isActive(item, pathname)}
								onNavigate={() => setOpen(false)}
							/>
						))}
					</nav>
					{inChat ? (
						<AgentBuilderSidebar
							className="flex border-t"
							onNavigate={() => setOpen(false)}
						/>
					) : null}
				</SheetContent>
			</Sheet>
		</>
	);
}
