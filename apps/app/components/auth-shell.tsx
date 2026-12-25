import { LogoLockup, Wordmark } from "@crm/ui/components/logo";
import { VehicleIllustration } from "@crm/ui/components/vehicle-illustration";
import Link from "next/link";
import type { ReactNode } from "react";
import { t } from "@/lib/i18n";

export function AuthShell({ children }: { children: ReactNode }) {
	return (
		<main className="theme-light grid min-h-svh bg-card text-foreground lg:grid-cols-2">
			<section className="relative isolate hidden min-h-svh flex-col justify-between overflow-hidden bg-primary p-12 lg:flex">
				<span
					aria-hidden="true"
					className="pointer-events-none absolute -right-32 -bottom-48 -z-10 size-160 rounded-full bg-brand"
				/>
				<Link
					href="/"
					aria-label={t.navigation.accueil}
					className="flex w-fit rounded-md outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-sidebar focus-visible:outline-offset-2"
				>
					<Wordmark tone="onBrand" className="text-4xl" />
				</Link>

				<p className="max-w-[16ch] font-semibold text-brand-foreground text-hero">
					{t.navigation.slogan}
				</p>

				<span aria-hidden="true" className="w-full max-w-lg self-end">
					<VehicleIllustration drawing="suv" shade="white" />
				</span>
			</section>

			<section className="flex min-h-svh flex-col px-4 py-8 sm:px-8 lg:px-16">
				<div className="flex flex-1 items-center justify-center py-8">
					<div className="flex w-full max-w-sm flex-col gap-8">{children}</div>
				</div>
			</section>
		</main>
	);
}

export function AuthHeading({
	title,
	description,
}: {
	title: string;
	description: ReactNode;
}) {
	return (
		<div className="flex flex-col gap-6 text-left">
			<Link
				href="/"
				aria-label={t.navigation.accueil}
				className="flex w-fit rounded-md outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2 lg:hidden"
			>
				<LogoLockup markClassName="size-8" wordmarkClassName="text-2xl" />
			</Link>
			<div className="flex flex-col gap-1">
				<h1 className="font-semibold text-display leading-10 text-balance">
					{title}
				</h1>
				<p className="max-w-[40ch] text-muted-foreground text-sm leading-6 text-pretty">
					{description}
				</p>
			</div>
		</div>
	);
}
