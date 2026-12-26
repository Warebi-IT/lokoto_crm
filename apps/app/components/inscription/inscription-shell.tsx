import { LogoLockup } from "@crm/ui/components/logo";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { t } from "@/lib/i18n";

const SHOTS = [
	{ src: "/inscription/planning.webp", width: 1280, height: 800 },
	{ src: "/inscription/contrat.webp", width: 1280, height: 800 },
	{ src: "/inscription/finance.webp", width: 1280, height: 800 },
] as const;

export function InscriptionShell({
	children,
	cta,
}: {
	children: ReactNode;
	cta?: ReactNode;
}) {
	return (
		<main className="theme-light min-h-svh bg-background text-foreground">
			<div className="mx-auto grid w-full max-w-320 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
				<section className="flex flex-col gap-6 lg:col-start-1 lg:row-start-1">
					<Link
						href="/inscription"
						aria-label={t.navigation.accueil}
						className="flex w-fit rounded-md outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
					>
						<LogoLockup markClassName="size-8" wordmarkClassName="text-2xl" />
					</Link>
					<h1 className="max-w-[20ch] font-semibold text-display text-balance sm:text-hero">
						{t.inscription.promesse}
					</h1>
					{cta ? <div className="lg:hidden">{cta}</div> : null}
				</section>

				<section
					id="choix"
					className="scroll-mt-8 lg:col-start-2 lg:row-span-2 lg:row-start-1"
				>
					<div className="flex flex-col gap-6 rounded-2xl bg-card p-4 sm:p-6 lg:sticky lg:top-8">
						{children}
					</div>
				</section>

				<section className="flex flex-col gap-8 lg:col-start-1 lg:row-start-2">
					{t.inscription.benefices.map((benefit, index) => {
						const shot = SHOTS[index];
						return (
							<article key={benefit.titre} className="flex flex-col gap-4">
								<div className="flex flex-col gap-1">
									<h2 className="font-semibold text-xl leading-8">
										{benefit.titre}
									</h2>
									<p className="max-w-[60ch] text-muted-foreground">
										{benefit.texte}
									</p>
								</div>
								{shot ? (
									<Image
										src={shot.src}
										width={shot.width}
										height={shot.height}
										alt={benefit.alt}
										sizes="(min-width: 1024px) 600px, 100vw"
										className="h-auto w-full rounded-lg bg-panel"
									/>
								) : null}
							</article>
						);
					})}
				</section>
			</div>
		</main>
	);
}
