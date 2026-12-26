"use client";

import { Button } from "@crm/ui/components/button";
import { cn } from "@crm/ui/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { t } from "@/lib/i18n";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";

type SettingsNavItem = {
	title: string;
	href: string;
};

const ROOT = "/settings";

const SSO_HREF = `${ROOT}/sso`;

const ITEMS: SettingsNavItem[] = [
	{ title: t.settings.general, href: ROOT },
	{ title: t.settings.connexions, href: `${ROOT}/connections` },
	{ title: t.settings.devises, href: `${ROOT}/currencies` },
	{ title: t.settings.membres, href: `${ROOT}/members` },
	{ title: t.audit.journal, href: `${ROOT}/audit` },
	{ title: t.audit.corbeille, href: `${ROOT}/trash` },
	{ title: "SSO", href: SSO_HREF },
];

function visibleItems(showSso: boolean): SettingsNavItem[] {
	return showSso ? ITEMS : ITEMS.filter((item) => item.href !== SSO_HREF);
}

function isActive(href: string, root: string, pathname: string): boolean {
	return href === root ? pathname === href : pathname.startsWith(href);
}

function NavLink({
	item,
	active,
	className,
}: {
	item: SettingsNavItem;
	active: boolean;
	className: string;
}) {
	return (
		<Button
			asChild
			variant="ghost"
			className={cn(
				"justify-start font-normal text-muted-foreground",
				active &&
					"bg-muted text-foreground hover:bg-muted hover:text-foreground",
				className,
			)}
		>
			<Link
				href={item.href}
				prefetch
				aria-current={active ? "page" : undefined}
				transitionTypes={["nav-lateral"]}
			>
				{item.title}
			</Link>
		</Button>
	);
}

export function SettingsSidebarFallback({ showSso }: { showSso: boolean }) {
	const shown = visibleItems(showSso);

	return (
		<>
			<aside className="hidden w-56 shrink-0 border-r md:block [view-transition-name:settings-sidebar]">
				<nav
					aria-label={t.settings.parametresDeLAgence}
					aria-busy="true"
					className="flex flex-col gap-1 p-4"
				>
					{shown.map((item) => (
						<Button
							key={item.href}
							variant="ghost"
							disabled
							className="w-full justify-start px-4 font-normal text-muted-foreground"
						>
							{item.title}
						</Button>
					))}
				</nav>
			</aside>

			<nav
				aria-label={t.settings.parametresDeLAgence}
				aria-busy="true"
				className="flex gap-1 overflow-x-auto border-b p-2 md:hidden [view-transition-name:settings-sidebar]"
			>
				{shown.map((item) => (
					<Button
						key={item.href}
						variant="ghost"
						disabled
						className="shrink-0 justify-start px-4 font-normal text-muted-foreground"
					>
						{item.title}
					</Button>
				))}
			</nav>
		</>
	);
}

export function SettingsSidebar({ showSso }: { showSso: boolean }) {
	const pathname = usePathname();
	const workspaceUrl = useWorkspaceUrl();

	const root = workspaceUrl(ROOT);
	const items = useMemo(
		() =>
			visibleItems(showSso).map((item) => ({
				...item,
				href: workspaceUrl(item.href),
			})),
		[workspaceUrl, showSso],
	);

	return (
		<>
			<aside className="hidden w-56 shrink-0 border-r md:block [view-transition-name:settings-sidebar]">
				<nav
					aria-label={t.settings.parametresDeLAgence}
					className="flex flex-col gap-1 p-4"
				>
					{items.map((item) => (
						<NavLink
							key={item.href}
							item={item}
							active={isActive(item.href, root, pathname)}
							className="w-full px-4"
						/>
					))}
				</nav>
			</aside>

			<nav
				aria-label={t.settings.parametresDeLAgence}
				className="flex gap-1 overflow-x-auto border-b p-2 md:hidden [view-transition-name:settings-sidebar]"
			>
				{items.map((item) => (
					<NavLink
						key={item.href}
						item={item}
						active={isActive(item.href, root, pathname)}
						className="shrink-0 px-4"
					/>
				))}
			</nav>
		</>
	);
}
