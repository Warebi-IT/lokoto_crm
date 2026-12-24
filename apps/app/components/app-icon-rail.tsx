"use client";

import Calendar from "@carbon/icons-react/es/Calendar";
import type { CarbonIconType } from "@carbon/icons-react/es/CarbonIcon";
import CarFront from "@carbon/icons-react/es/CarFront";
import Chat from "@carbon/icons-react/es/Chat";
import Close from "@carbon/icons-react/es/Close";
import Currency from "@carbon/icons-react/es/Currency";
import Dashboard from "@carbon/icons-react/es/Dashboard";
import DocumentSigned from "@carbon/icons-react/es/DocumentSigned";
import Receipt from "@carbon/icons-react/es/Receipt";
import Settings from "@carbon/icons-react/es/Settings";
import UserMultiple from "@carbon/icons-react/es/UserMultiple";
import type { Permission } from "@crm/auth/permissions";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
} from "@crm/ui/components/sheet";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@crm/ui/components/tooltip";
import { cn } from "@crm/ui/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { AgentBuilderSidebar } from "@/components/agent-builder/agent-builder-sidebar";
import { usePrefetchSection } from "@/components/crm/section-prefetch";
import { useMobileNav } from "@/components/mobile-nav";
import { t } from "@/lib/i18n";
import { usePermission } from "@/lib/use-permission";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";

type RailItem = {
	title: string;
	href: string;
	icon: CarbonIconType;
	match: "exact" | "prefix";
	related?: string[];
	permission?: Permission;
};

const ITEMS: RailItem[] = [
	{
		title: t.navigation.vueDEnsemble,
		href: "/",
		icon: Dashboard,
		match: "exact",
	},
	{
		title: t.navigation.finance,
		href: "/finance",
		icon: Currency,
		match: "prefix",
		permission: "revenue.view",
	},
	{
		title: t.navigation.clients,
		href: "/contacts",
		icon: UserMultiple,
		match: "prefix",
	},
	{
		title: t.navigation.vehicules,
		href: "/vehicles",
		icon: CarFront,
		match: "prefix",
	},
	{
		title: t.navigation.planning,
		href: "/planning",
		icon: Calendar,
		match: "prefix",
	},
	{
		title: t.navigation.disponibilite,
		href: "/availability",
		icon: Calendar,
		match: "prefix",
	},
	{
		title: t.navigation.contratsDeLocation,
		href: "/rental-contracts",
		icon: DocumentSigned,
		match: "prefix",
	},
	{
		title: t.billing.factures,
		href: "/invoices",
		icon: Receipt,
		match: "prefix",
	},
	{
		title: t.navigation.chat,
		href: "/chat",
		icon: Chat,
		match: "prefix",
		related: ["/agents"],
	},
	{
		title: t.navigation.parametres,
		href: "/settings",
		icon: Settings,
		match: "prefix",
	},
];

function isActive(item: RailItem, pathname: string): boolean {
	return (
		pathname === item.href ||
		(item.match === "prefix" && pathname.startsWith(item.href)) ||
		Boolean(item.related?.some((prefix) => pathname.startsWith(prefix)))
	);
}

function RailLink({
	item,
	active,
	onPrefetch,
}: {
	item: RailItem;
	active: boolean;
	onPrefetch: () => void;
}) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					asChild
					variant="ghost"
					size="icon"
					className={cn(
						"text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground aria-expanded:bg-sidebar-accent aria-expanded:text-sidebar-foreground",
						active &&
							"bg-sidebar-accent text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground",
					)}
				>
					<Link
						href={item.href}
						prefetch
						onMouseEnter={onPrefetch}
						onFocus={onPrefetch}
						aria-current={active ? "page" : undefined}
						transitionTypes={["nav-lateral"]}
					>
						<Icon icon={item.icon} />
						<span className="sr-only">{item.title}</span>
					</Link>
				</Button>
			</TooltipTrigger>
			<TooltipContent side="right">{item.title}</TooltipContent>
		</Tooltip>
	);
}

function MobileRailLink({
	item,
	active,
	onNavigate,
	onPrefetch,
}: {
	item: RailItem;
	active: boolean;
	onNavigate: () => void;
	onPrefetch: () => void;
}) {
	return (
		<Button
			asChild
			variant="ghost"
			className={cn(
				"justify-start gap-3 text-muted-foreground",
				active &&
					"bg-muted text-foreground hover:bg-muted hover:text-foreground",
			)}
		>
			<Link
				href={item.href}
				prefetch
				onMouseEnter={onPrefetch}
				onFocus={onPrefetch}
				aria-current={active ? "page" : undefined}
				onClick={onNavigate}
				transitionTypes={[
					item.title === t.navigation.chat ? "nav-forward" : "nav-lateral",
				]}
			>
				<Icon icon={item.icon} />
				<span>{item.title}</span>
			</Link>
		</Button>
	);
}

function MobileRailIconLink({
	item,
	active,
	onNavigate,
	onPrefetch,
}: {
	item: RailItem;
	active: boolean;
	onNavigate: () => void;
	onPrefetch: () => void;
}) {
	return (
		<Button
			asChild
			variant="ghost"
			size="icon"
			className={cn(
				"text-muted-foreground",
				active &&
					"bg-muted text-foreground hover:bg-muted hover:text-foreground",
			)}
		>
			<Link
				href={item.href}
				prefetch
				onMouseEnter={onPrefetch}
				onFocus={onPrefetch}
				aria-current={active ? "page" : undefined}
				onClick={onNavigate}
			>
				<Icon icon={item.icon} />
				<span className="sr-only">{item.title}</span>
			</Link>
		</Button>
	);
}

export function AppIconRailFallback() {
	return (
		<nav
			aria-label={t.navigation.navigationPrincipale}
			aria-busy="true"
			className="hidden w-14 shrink-0 flex-col items-center gap-1 rail-surface border-sidebar-border border-r py-3 md:flex [view-transition-name:app-rail]"
		>
			{ITEMS.map((item) => (
				<Button
					key={item.href}
					variant="ghost"
					size="icon"
					disabled
					className="text-sidebar-foreground/40"
				>
					<Icon icon={item.icon} />
					<span className="sr-only">{item.title}</span>
				</Button>
			))}
		</nav>
	);
}

export function AppIconRail() {
	const pathname = usePathname();
	const workspaceUrl = useWorkspaceUrl();
	const { open, setOpen } = useMobileNav();
	const prefetchSection = usePrefetchSection();
	const seesRevenue = usePermission("revenue.view");

	const items = useMemo(
		() =>
			ITEMS.filter((item) => !item.permission || seesRevenue).map((item) => ({
				...item,
				section: item.href,
				href: workspaceUrl(item.href),
				related: item.related?.map((path) => workspaceUrl(path)),
			})),
		[workspaceUrl, seesRevenue],
	);
	const inChat = items.some(
		(item) => item.title === t.navigation.chat && isActive(item, pathname),
	);

	return (
		<>
			<nav
				aria-label={t.navigation.navigationPrincipale}
				className="hidden w-14 shrink-0 flex-col items-center gap-1 rail-surface border-sidebar-border border-r py-3 md:flex [view-transition-name:app-rail]"
			>
				{items.map((item) => (
					<RailLink
						key={item.href}
						item={item}
						active={isActive(item, pathname)}
						onPrefetch={() => prefetchSection(item.section)}
					/>
				))}
			</nav>

			<Sheet open={open} onOpenChange={setOpen}>
				{inChat ? (
					<SheetContent
						side="left"
						showCloseButton={false}
						className="w-5/6 max-w-sm flex-row gap-0 p-0"
					>
						<SheetHeader className="sr-only">
							<SheetTitle>
								{t.navigation.navigationEtConversationsDeLAgent}
							</SheetTitle>
						</SheetHeader>
						<nav
							aria-label={t.navigation.navigationPrincipale}
							className="flex w-14 shrink-0 flex-col items-center gap-1 border-r py-3"
						>
							<Button
								variant="ghost"
								size="icon"
								aria-label={t.navigation.fermerLaNavigation}
								onClick={() => setOpen(false)}
							>
								<Icon icon={Close} />
							</Button>
							<div className="my-1 h-px w-5 bg-border" />
							{items.map((item) => (
								<MobileRailIconLink
									key={item.href}
									item={item}
									active={isActive(item, pathname)}
									onNavigate={() => setOpen(false)}
									onPrefetch={() => prefetchSection(item.section)}
								/>
							))}
						</nav>
						<AgentBuilderSidebar
							className="flex flex-1"
							onNavigate={() => setOpen(false)}
						/>
					</SheetContent>
				) : (
					<SheetContent side="left" className="w-64 gap-0 p-0">
						<SheetHeader>
							<SheetTitle>{t.navigation.navigation}</SheetTitle>
						</SheetHeader>
						<nav
							aria-label={t.navigation.navigationPrincipale}
							className="flex flex-1 flex-col gap-1 p-2"
						>
							{items.map((item) => (
								<MobileRailLink
									key={item.href}
									item={item}
									active={isActive(item, pathname)}
									onNavigate={() => setOpen(false)}
									onPrefetch={() => prefetchSection(item.section)}
								/>
							))}
						</nav>
					</SheetContent>
				)}
			</Sheet>
		</>
	);
}
