import { cn } from "@crm/ui/lib/utils";
import type * as React from "react";

function RecordTile({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="record-tile"
			className={cn(
				"relative flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4 transition-colors duration-150 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring hover:bg-muted",
				className,
			)}
			{...props}
		/>
	);
}

function RecordTileHeader({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="record-tile-header"
			className={cn("flex min-w-0 items-start justify-between gap-2", className)}
			{...props}
		/>
	);
}

function RecordTileTitle({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="record-tile-title"
			className={cn("min-w-0 truncate font-semibold text-base leading-6", className)}
			{...props}
		/>
	);
}

function RecordTileLine({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="record-tile-line"
			className={cn(
				"flex min-w-0 items-center justify-between gap-2 text-muted-foreground text-sm leading-6",
				className,
			)}
			{...props}
		/>
	);
}

function RecordTileAmount({ className, ...props }: React.ComponentProps<"span">) {
	return (
		<span
			data-slot="record-tile-amount"
			className={cn("shrink-0 font-numeric font-semibold text-foreground", className)}
			{...props}
		/>
	);
}

function RecordTileMedia({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="record-tile-media"
			className={cn(
				"relative -mx-4 -mt-4 mb-2 flex aspect-3/2 items-center justify-center overflow-hidden rounded-t-xl bg-muted text-muted-foreground",
				className,
			)}
			{...props}
		/>
	);
}

const recordTileLinkClassName =
	"outline-none after:absolute after:inset-0 after:rounded-xl";

export {
	recordTileLinkClassName,
	RecordTile,
	RecordTileMedia,
	RecordTileAmount,
	RecordTileHeader,
	RecordTileLine,
	RecordTileTitle,
};
