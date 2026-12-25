import { Spinner } from "@crm/ui/components/spinner";
import { cn } from "@crm/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";

const buttonVariants = cva(
	"group/button relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent bg-clip-padding font-medium text-sm leading-6 whitespace-nowrap transition-[color,background-color,border-color,opacity] duration-150 outline-hidden select-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:bg-primary/90",
				outline:
					"border-input bg-card text-foreground hover:bg-muted aria-expanded:bg-muted",
				"outline-ghost":
					"border-input text-foreground hover:bg-muted aria-expanded:bg-muted",
				secondary:
					"bg-secondary text-secondary-foreground hover:bg-accent aria-expanded:bg-accent",
				ghost: "text-foreground hover:bg-muted aria-expanded:bg-muted",
				destructive:
					"bg-destructive text-destructive-foreground hover:bg-destructive/90",
				contrast: "bg-foreground text-background hover:bg-foreground/90",
				ink: "bg-ink text-ink-foreground hover:bg-ink/90",
				inverse:
					"bg-primary-foreground text-highlight-foreground hover:bg-primary-foreground/90 focus-visible:outline-primary-foreground",
				chip: "bg-card text-foreground hover:bg-muted aria-expanded:bg-muted",
				link: "text-primary-text underline-offset-4 hover:underline",
			},
			size: {
				default: "h-12 gap-2 px-6",
				xs: "h-8 gap-1 px-2 text-xs pointer-coarse:h-11 [&_svg:not([class*='size-'])]:size-4",
				sm: "h-10 gap-1 px-4 pointer-coarse:h-12",
				lg: "h-12 gap-2 px-6",
				xl: "h-12 gap-2 px-6 text-base",
				icon: "size-12",
				"icon-xs": "size-8 pointer-coarse:size-11",
				"icon-sm": "size-10 pointer-coarse:size-12",
				"icon-lg": "size-12",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

function Button({
	className,
	variant = "default",
	size = "default",
	asChild = false,
	pending = false,
	disabled,
	children,
	...props
}: React.ComponentProps<"button"> &
	VariantProps<typeof buttonVariants> & {
		asChild?: boolean;
		pending?: boolean;
	}) {
	const Comp = asChild ? Slot.Root : "button";
	const showPending = pending && !asChild;

	return (
		<Comp
			data-slot="button"
			data-variant={variant}
			data-size={size}
			aria-busy={showPending || undefined}
			disabled={showPending || disabled}
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		>
			{showPending ? (
				<>
					<span className="invisible contents">
						{children}
					</span>
					<Spinner className="absolute" />
				</>
			) : (
				children
			)}
		</Comp>
	);
}

export { Button, buttonVariants };
