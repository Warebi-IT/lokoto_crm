"use client";

import { cn } from "@crm/ui/lib/utils";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import type * as React from "react";

function ChoiceCards({
	className,
	...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
	return (
		<RadioGroupPrimitive.Root
			data-slot="choice-cards"
			className={cn("grid grid-cols-2 gap-2", className)}
			{...props}
		/>
	);
}

function ChoiceCard({
	title,
	description,
	media,
	className,
	...props
}: Omit<React.ComponentProps<typeof RadioGroupPrimitive.Item>, "title"> & {
	title: React.ReactNode;
	description?: React.ReactNode;
	media?: React.ReactNode;
}) {
	return (
		<RadioGroupPrimitive.Item
			data-slot="choice-card"
			className={cn(
				"flex min-h-18 min-w-0 flex-col items-start justify-center gap-1 rounded-xl bg-card px-4 py-2 text-left text-foreground outline-hidden transition-colors duration-150 hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=checked]:bg-ink data-[state=checked]:text-ink-foreground motion-reduce:transition-none",
				className,
			)}
			{...props}
		>
			{media ? (
				<span
					data-slot="choice-card-media"
					className="flex w-full items-center justify-center rounded-lg bg-panel px-2 py-1"
				>
					{media}
				</span>
			) : null}
			<span className="font-medium text-base leading-6">{title}</span>
			{description ? (
				<span className="wrap-break-word text-xs leading-4 opacity-80">
					{description}
				</span>
			) : null}
		</RadioGroupPrimitive.Item>
	);
}

export { ChoiceCard, ChoiceCards };
