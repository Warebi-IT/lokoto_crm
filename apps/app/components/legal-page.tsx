import { LEGAL_TEXTS_READY, TERMS_VERSION } from "@crm/auth/legal";
import { LogoLockup } from "@crm/ui/components/logo";
import Link from "next/link";
import { t } from "@/lib/i18n";

export function LegalPage({
	title,
	sections,
}: {
	title: string;
	sections: readonly string[];
}) {
	return (
		<main className="theme-light min-h-svh bg-background text-foreground">
			<div className="mx-auto flex w-full max-w-160 flex-col gap-8 px-4 py-8 sm:px-8">
				<Link
					href="/"
					aria-label={t.legal.retour}
					className="flex w-fit rounded-md outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
				>
					<LogoLockup markClassName="size-8" wordmarkClassName="text-2xl" />
				</Link>

				<div className="flex flex-col gap-1">
					<h1 className="font-semibold text-display leading-10 text-balance">
						{title}
					</h1>
					<p className="text-muted-foreground">
						{t.legal.version(TERMS_VERSION)}
					</p>
				</div>

				{LEGAL_TEXTS_READY ? null : (
					<p className="rounded-2xl bg-panel p-4">{t.legal.brouillon}</p>
				)}

				<div className="flex flex-col gap-6 rounded-2xl bg-card p-6">
					{sections.map((section, index) => (
						<section key={section} className="flex flex-col gap-1">
							<h2 className="font-semibold text-xl leading-8">
								{index + 1}. {section}
							</h2>
							<p className="text-muted-foreground">{t.legal.aCompleter}</p>
						</section>
					))}
				</div>

				<Link href="/" className="w-fit text-primary-text underline">
					{t.legal.retour}
				</Link>
			</div>
		</main>
	);
}
