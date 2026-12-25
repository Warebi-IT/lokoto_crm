import { cn } from "@crm/ui/lib/utils";
import type * as React from "react";

export const LOKOTO_NAME = "Lokoto";

export const LOKOTO_MARK_PATH = "M190 112h76v220h108v68H190z";

const Logo = ({ className, ...props }: React.SVGProps<SVGSVGElement>) => (
	<svg
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 512 512"
		role="img"
		aria-label={LOKOTO_NAME}
		className={cn("shrink-0", className)}
		{...props}
	>
		<rect width="512" height="512" rx="96" fill="var(--brand)" />
		<path d={LOKOTO_MARK_PATH} fill="var(--brand-foreground)" />
	</svg>
);

type WordmarkTone = "brand" | "rail" | "onBrand" | "current";

const WORDMARK_TONE: Record<WordmarkTone, string> = {
	brand: "text-brand dark:text-highlight",
	rail: "text-sidebar-primary",
	onBrand: "text-sidebar",
	current: "",
};

function Wordmark({
	tone = "brand",
	className,
	...props
}: React.ComponentProps<"span"> & { tone?: WordmarkTone }) {
	return (
		<span
			data-slot="wordmark"
			className={cn(
				"font-sans font-semibold leading-none tracking-tight",
				WORDMARK_TONE[tone],
				className,
			)}
			{...props}
		>
			{LOKOTO_NAME}
		</span>
	);
}

function LogoLockup({
	tone = "brand",
	className,
	markClassName,
	wordmarkClassName,
}: {
	tone?: WordmarkTone;
	className?: string;
	markClassName?: string;
	wordmarkClassName?: string;
}) {
	return (
		<span
			role="img"
			aria-label={LOKOTO_NAME}
			className={cn("inline-flex items-center gap-2", className)}
		>
			<Logo aria-hidden="true" className={cn("size-6", markClassName)} />
			<Wordmark
				aria-hidden="true"
				tone={tone}
				className={cn("text-xl", wordmarkClassName)}
			/>
		</span>
	);
}

export { Logo, LogoLockup, Wordmark };
export default Logo;
