import { Skeleton } from "@crm/ui/components/skeleton";
import { Spinner } from "@crm/ui/components/spinner";
import { cn } from "@crm/ui/lib/utils";
import type * as React from "react";
import { t } from "@/lib/i18n";
import { PageTransition } from "./page-transition";

function PageShell({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<PageTransition>
			<main
				data-slot="page-shell-scroll"
				className="flex min-w-0 flex-1 flex-col overflow-y-auto px-4 pt-2 pb-8 md:px-8 md:pt-8"
			>
				<div
					data-slot="page-shell"
					className={cn(
						"mx-auto flex w-full min-w-0 max-w-7xl flex-1 flex-col gap-8",
						className,
					)}
					{...props}
				/>
			</main>
		</PageTransition>
	);
}

function PageShellHeader({
	className,
	children,
	...props
}: React.ComponentProps<"div">) {
	return (
		<header
			data-slot="page-shell-header"
			className={cn(
				"flex flex-col gap-4 [view-transition-name:page-header]",
				className,
			)}
			{...props}
		>
			<div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 lg:grid-cols-[minmax(16rem,1fr)_auto]">
				{children}
			</div>
		</header>
	);
}

function PageShellHeading({
	className,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="page-shell-heading"
			className={cn("contents", className)}
			{...props}
		/>
	);
}

function PageShellTitle({ className, ...props }: React.ComponentProps<"h1">) {
	return (
		<h1
			data-slot="page-shell-title"
			className={cn(
				"col-start-1 row-start-1 min-w-0 self-center text-balance wrap-break-word font-semibold text-display md:text-hero",
				className,
			)}
			{...props}
		/>
	);
}

function PageShellDescription({
	className,
	...props
}: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="page-shell-description"
			className={cn(
				"col-span-full row-start-2 text-balance text-base text-muted-foreground leading-6 lg:col-span-1",
				className,
			)}
			{...props}
		/>
	);
}

function PageShellActions({
	className,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="page-shell-actions"
			className={cn(
				"col-span-full row-start-3 flex min-w-0 flex-wrap items-center gap-2 pt-2 lg:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:justify-end lg:self-center lg:justify-self-end lg:pt-0",
				className,
			)}
			{...props}
		/>
	);
}

function PageShellContent({
	className,
	children,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="page-shell-content"
			className={cn(
				"@container/page-content flex flex-1 flex-col gap-8",
				className,
			)}
			{...props}
		>
			{children}
		</div>
	);
}

function PageShellLoading() {
	return (
		<div aria-busy="true" className="flex justify-center py-12">
			<Spinner size="lg" />
		</div>
	);
}

function PageShellFallback() {
	return (
		<PageShell aria-busy="true">
			<div className="flex flex-col gap-6" aria-hidden="true">
				<div className="flex flex-col gap-4">
					<Skeleton className="h-8 w-48 max-w-full" />
					<Skeleton className="h-4 w-72 max-w-full" />
				</div>
				<div className="flex flex-col gap-4">
					<Skeleton className="h-14 w-full rounded-lg" />
					<Skeleton className="h-14 w-full rounded-lg" />
					<Skeleton className="h-40 w-full rounded-xl" />
				</div>
			</div>
			<span role="status" className="sr-only">
				{t.navigation.chargementDeLaPage}
			</span>
		</PageShell>
	);
}

export {
	PageShell,
	PageShellActions,
	PageShellContent,
	PageShellDescription,
	PageShellFallback,
	PageShellHeader,
	PageShellHeading,
	PageShellLoading,
	PageShellTitle,
};
