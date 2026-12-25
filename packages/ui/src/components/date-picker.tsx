"use client";

import CalendarGlyph from "@carbon/icons-react/es/Calendar";
import { Button } from "@crm/ui/components/button";
import { Calendar } from "@crm/ui/components/calendar";
import { Icon } from "@crm/ui/components/icon";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@crm/ui/components/popover";
import { selectTriggerVariants } from "@crm/ui/components/select";
import {
	formatDay,
	formatShortDay,
	fromDay,
	toDay,
} from "@crm/ui/lib/format";
import { cn } from "@crm/ui/lib/utils";
import { labels } from "@crm/ui/lib/labels";
import type { VariantProps } from "class-variance-authority";
import { useState } from "react";

export function DatePicker({
	id,
	value,
	onChange,
	placeholder = labels.selectDate,
	variant,
	size = "default",
	min,
	short = false,
}: {
	id?: string;
	value: string | null | undefined;
	onChange: (next: string) => void;
	placeholder?: string;
	min?: string;
	short?: boolean;
} & VariantProps<typeof selectTriggerVariants> & {
	size?: "sm" | "default" | "lg";
}) {
	const [open, setOpen] = useState(false);
	const selected = fromDay(value);
	const earliest = fromDay(min);
	const thisYear = new Date().getFullYear();

	const choose = (next: string) => {
		setOpen(false);
		if (next !== (value ?? "")) onChange(next);
	};

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<button
					type="button"
					id={id}
					data-slot="date-picker-trigger"
					data-size={size}
					data-placeholder={selected ? undefined : ""}
					className={cn(selectTriggerVariants({ variant }), "w-full")}
				>
					<span className="line-clamp-1">
						{selected
							? short
								? formatShortDay(value)
								: formatDay(value)
							: placeholder}
					</span>
					<Icon
						icon={CalendarGlyph}
						className="size-4 text-muted-foreground transition-opacity"
					/>
				</button>
			</PopoverTrigger>
			<PopoverContent size="fit" align="start">
				<Calendar
					mode="single"
					selected={selected}
					startMonth={earliest ?? new Date(thisYear - 10, 0)}
					endMonth={new Date(thisYear + 10, 11)}
					defaultMonth={selected ?? earliest}
					disabled={earliest ? { before: earliest } : undefined}
					onSelect={(next) => choose(next ? toDay(next) : "")}
					captionLayout="dropdown"
					autoFocus
				/>
				{selected ? (
					<div className="border-t p-1">
						<Button
							variant="ghost"
							size="sm"
							className="w-full justify-start"
							onClick={() => choose("")}
						>
							{labels.clear}
						</Button>
					</div>
				) : null}
			</PopoverContent>
		</Popover>
	);
}
