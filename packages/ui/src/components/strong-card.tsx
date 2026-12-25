import { cn } from "@crm/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

const strongCardVariants = cva(
	"relative isolate flex min-w-0 flex-col gap-4 overflow-hidden rounded-xl p-6 md:p-8",
	{
		variants: {
			tone: {
				primary: "bg-primary text-primary-foreground",
				highlight: "bg-highlight text-highlight-foreground",
				quiet: "bg-card text-card-foreground",
			},
		},
		defaultVariants: { tone: "primary" },
	},
);

function StrongCard({
	className,
	tone = "primary",
	decorated = true,
	children,
	...props
}: React.ComponentProps<"section"> &
	VariantProps<typeof strongCardVariants> & { decorated?: boolean }) {
	return (
		<section
			data-slot="strong-card"
			data-tone={tone}
			className={cn(strongCardVariants({ tone }), className)}
			{...props}
		>
			{decorated && tone === "primary" ? (
				<span
					aria-hidden="true"
					className="pointer-events-none absolute -right-24 -bottom-40 -z-10 size-96 rounded-full bg-brand"
				/>
			) : null}
			{children}
		</section>
	);
}

function StrongCardTag({ className, ...props }: React.ComponentProps<"span">) {
	return (
		<span
			data-slot="strong-card-tag"
			className={cn(
				"inline-flex w-fit items-center gap-1 rounded-full bg-highlight px-2 py-1 font-medium text-highlight-foreground text-xs leading-4",
				className,
			)}
			{...props}
		/>
	);
}

function StrongCardTitle({ className, ...props }: React.ComponentProps<"h2">) {
	return (
		<h2
			data-slot="strong-card-title"
			className={cn(
				"wrap-break-word font-semibold text-2xl leading-8 tracking-tight md:text-display",
				className,
			)}
			{...props}
		/>
	);
}

function StrongCardText({ className, ...props }: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="strong-card-text"
			className={cn("text-base leading-6 opacity-90", className)}
			{...props}
		/>
	);
}

function StrongCardFigure({
	className,
	...props
}: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="strong-card-figure"
			className={cn(
				"min-w-0 wrap-break-word font-numeric font-semibold text-figure md:text-figure-lg",
				className,
			)}
			{...props}
		/>
	);
}

function StrongCardActions({
	className,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="strong-card-actions"
			className={cn("mt-auto flex flex-wrap items-center gap-2", className)}
			{...props}
		/>
	);
}

export {
	StrongCard,
	StrongCardActions,
	StrongCardFigure,
	StrongCardTag,
	StrongCardText,
	StrongCardTitle,
	strongCardVariants,
};
