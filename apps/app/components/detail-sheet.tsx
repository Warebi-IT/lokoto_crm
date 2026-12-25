"use client";

import ArrowLeft from "@carbon/icons-react/es/ArrowLeft";
import Close from "@carbon/icons-react/es/Close";
import { Button } from "@crm/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@crm/ui/components/empty";
import type { CarbonIcon } from "@crm/ui/components/icon";
import { Icon } from "@crm/ui/components/icon";
import type { SheetSize } from "@crm/ui/components/sheet";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@crm/ui/components/tabs";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@crm/ui/components/tooltip";
import { cn } from "@crm/ui/lib/utils";
import { type ReactNode, useRef, useState } from "react";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/components/responsive-sheet";
import { t } from "@/lib/i18n";

const GUTTER = "px-6";

export const SECTION_TITLE =
	"font-medium text-muted-foreground text-xs uppercase tracking-wider";

export const PROPERTY_ROW = "grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2";

export const PROPERTY_LABEL = "text-muted-foreground text-xs";

const PROPERTY_CELL = "border border-transparent py-1";

export function DetailSheet({
	open,
	onOpenChange,
	size = "2xl",
	className,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	size?: SheetSize;
	className?: string;
	children: ReactNode;
}) {
	const content = useRef<HTMLDivElement>(null);

	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent
				ref={content}
				side="right"
				size={size}
				showCloseButton={false}
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					content.current?.focus();
				}}
				className={cn("flex flex-col gap-0 p-0", className)}
			>
				{children}
			</SheetContent>
		</Sheet>
	);
}

export function DetailSheetHeader({
	media,
	title,
	description,
	note,
	actions,
	onBack,
	onClose,
}: {
	media?: ReactNode;
	title: ReactNode;
	description?: ReactNode;
	note?: ReactNode;
	actions?: ReactNode;
	onBack?: () => void;
	onClose: () => void;
}) {
	return (
		<SheetHeader className={cn("gap-0 border-b py-4", GUTTER)}>
			<div className="flex flex-wrap items-start gap-4">
				{onBack ? (
					<Tooltip>
						<TooltipTrigger asChild>
							<Button variant="ghost" size="icon-sm" onClick={onBack}>
								<Icon icon={ArrowLeft} />
								<span className="sr-only">{t.navigation.retour}</span>
							</Button>
						</TooltipTrigger>
						<TooltipContent>{t.navigation.retour}</TooltipContent>
					</Tooltip>
				) : null}

				{media}

				<div className="order-1 flex min-w-0 flex-1 flex-col gap-1 pt-1">
					<SheetTitle size="lg" className="wrap-break-word">
						{title}
					</SheetTitle>
					{description ? (
						<SheetDescription className="wrap-break-word">
							{description}
						</SheetDescription>
					) : null}
					{note ? (
						<div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
							{note}
						</div>
					) : null}
				</div>

				{actions ? (
					<div className="order-3 flex basis-full flex-wrap items-center gap-2 md:order-2 md:basis-auto">
						{actions}
					</div>
				) : null}

				<Button
					variant="ghost"
					size="icon-sm"
					onClick={onClose}
					className="order-2 md:order-3"
				>
					<Icon icon={Close} />
					<span className="sr-only">{t.navigation.fermer}</span>
				</Button>
			</div>
		</SheetHeader>
	);
}

export function DetailSheetStats({ children }: { children: ReactNode }) {
	return (
		<dl className="grid shrink-0 grid-cols-2 bg-panel text-panel-foreground sm:flex">
			{children}
		</dl>
	);
}

export function DetailSheetStat({
	label,
	icon,
	children,
}: {
	label: ReactNode;
	icon?: CarbonIcon;
	children: ReactNode;
}) {
	return (
		<div className={cn("flex min-w-0 flex-1 flex-col gap-1 py-2", GUTTER)}>
			<dt className="flex items-center gap-2 truncate text-muted-foreground text-xs/5">
				{icon ? <Icon icon={icon} className="size-4" /> : null}
				{label}
			</dt>
			<dd className="min-w-0 wrap-break-word font-medium font-numeric text-sm/5">
				{children}
			</dd>
		</div>
	);
}

export type DetailSheetTab = {
	value: string;
	label: string;
	count?: number | null;
	content: ReactNode;
	keepMounted?: boolean;
	/** Marks a tab whose content is inherently negative (incidents, issues) — its active state reads as a warning, not the usual brand green. */
	destructive?: boolean;
};

export function DetailSheetTabs({
	tabs,
	value,
	onValueChange,
}: {
	tabs: DetailSheetTab[];
	value: string;
	onValueChange: (value: string) => void;
}) {
	const [opened] = useState(() => new Set<string>());
	opened.add(value);

	return (
		<Tabs
			value={value}
			onValueChange={onValueChange}
			className="flex min-h-0 flex-1 flex-col gap-0"
		>
			<TabsList
				variant="line"
				className={cn("w-full shrink-0 justify-start gap-6 border-b", GUTTER)}
			>
				{tabs.map((tab) => (
					<TabsTrigger
						key={tab.value}
						value={tab.value}
						className={
							tab.destructive
								? "group-data-[variant=line]/tabs-list:data-active:text-destructive after:bg-destructive"
								: undefined
						}
					>
						{tab.label}
						{tab.count ? (
							<span
								className={cn(
									"font-numeric",
									tab.destructive
										? "text-destructive"
										: "text-muted-foreground",
								)}
							>
								{tab.count}
							</span>
						) : null}
					</TabsTrigger>
				))}
			</TabsList>

			{tabs.map((tab) => (
				<TabsContent
					key={tab.value}
					value={tab.value}
					forceMount={
						tab.keepMounted && opened.has(tab.value) ? true : undefined
					}
					className="flex min-h-0 flex-1 flex-col overflow-hidden outline-none data-[state=inactive]:hidden"
				>
					{tab.content}
				</TabsContent>
			))}
		</Tabs>
	);
}

export function DetailSheetBody({ children }: { children: ReactNode }) {
	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
			{children}
		</div>
	);
}

export function DetailSheetSection({
	title,
	action,
	className,
	children,
}: {
	title?: ReactNode;
	action?: ReactNode;
	className?: string;
	children: ReactNode;
}) {
	return (
		<section
			className={cn(
				"space-y-2 border-b py-4 last:border-b-0",
				GUTTER,
				className,
			)}
		>
			{title || action ? (
				<div className="flex h-5 items-center justify-between gap-4">
					{title ? (
						<h3 className={cn(SECTION_TITLE, "flex items-center gap-2")}>
							<span
								aria-hidden
								className="size-1.5 shrink-0 rounded-full bg-primary"
							/>
							{title}
						</h3>
					) : (
						<span />
					)}
					{action}
				</div>
			) : null}
			{children}
		</section>
	);
}

export function DetailSheetSplit({ children }: { children: ReactNode }) {
	return (
		<div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
			{children}
		</div>
	);
}

export function DetailSheetMain({ children }: { children: ReactNode }) {
	return <div className="flex min-w-0 flex-1 flex-col">{children}</div>;
}

export function DetailSheetRail({ children }: { children: ReactNode }) {
	return (
		<div className="flex w-full min-w-0 shrink-0 flex-col lg:w-80">
			{children}
		</div>
	);
}

export function DetailSheetProperties({
	children,
	columns = 2,
}: {
	children: ReactNode;
	columns?: 1 | 2;
}) {
	return (
		<div className={cn("grid gap-x-8", columns === 2 && "sm:grid-cols-2")}>
			{children}
		</div>
	);
}

export function DetailSheetPending({
	fields,
	running,
}: {
	fields: string[];
	running: boolean;
}) {
	if (fields.length === 0) return null;

	return (
		<div className="flex flex-col gap-2 rounded-md bg-muted/40 p-4">
			<div className="flex items-center gap-2">
				<span
					aria-hidden
					className={cn(
						"size-1.5 shrink-0 rounded-full",
						running ? "bg-primary" : "bg-muted-foreground",
					)}
				/>
				<span className="font-medium text-xs">
					{running
						? t.navigation.lAgentFaitDesRecherches
						: t.navigation.pasEncoreConnu}
				</span>
			</div>
			<p className="text-pretty text-muted-foreground text-xs/5">
				{fields.join(", ")}
			</p>
		</div>
	);
}

export function DetailSheetProperty({
	label,
	wide = false,
	children,
}: {
	label: ReactNode;
	wide?: boolean;
	children: ReactNode;
}) {
	return (
		<div className={cn(PROPERTY_ROW, "items-start", wide && "sm:col-span-2")}>
			<span className={cn(PROPERTY_LABEL, PROPERTY_CELL, "text-xs/5")}>
				{label}
			</span>
			<div className={cn(PROPERTY_CELL, "min-w-0 px-2 text-xs/5")}>
				{children}
			</div>
		</div>
	);
}

export function DetailSheetProse({ children }: { children: ReactNode }) {
	return (
		<p className="text-pretty text-muted-foreground text-xs/5">{children}</p>
	);
}

export function DetailSheetEmpty({
	icon,
	title,
	description,
	action,
}: {
	icon: CarbonIcon;
	title: string;
	description: string;
	action?: ReactNode;
}) {
	return (
		<Empty className="flex-1">
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<Icon icon={icon} />
				</EmptyMedia>
				<EmptyTitle>{title}</EmptyTitle>
				<EmptyDescription>{description}</EmptyDescription>
			</EmptyHeader>
			{action ? <EmptyContent>{action}</EmptyContent> : null}
		</Empty>
	);
}
