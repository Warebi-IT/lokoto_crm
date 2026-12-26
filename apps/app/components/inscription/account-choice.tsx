import ArrowRight from "@carbon/icons-react/es/ArrowRight";
import { Badge } from "@crm/ui/components/badge";
import { Icon } from "@crm/ui/components/icon";
import Link from "next/link";
import { t } from "@/lib/i18n";

export function AccountChoice({ companyHref }: { companyHref: string }) {
	return (
		<div className="flex flex-col gap-6">
			<div className="flex flex-col gap-1">
				<h2 className="font-semibold text-xl leading-8">
					{t.inscription.choixTitre}
				</h2>
				<p className="text-muted-foreground">{t.inscription.choixAide}</p>
			</div>
			<ul className="flex flex-col gap-2">
				<li>
					<Link
						href={companyHref}
						className="flex min-h-20 items-center justify-between gap-4 rounded-2xl bg-panel px-4 py-4 outline-hidden transition-colors duration-150 hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2 motion-reduce:transition-none"
					>
						<span className="flex min-w-0 flex-col gap-1">
							<span className="font-semibold text-base leading-6">
								{t.inscription.entreprise}
							</span>
							<span className="text-muted-foreground">
								{t.inscription.entrepriseAide}
							</span>
						</span>
						<Icon
							icon={ArrowRight}
							size={24}
							className="shrink-0 text-primary-text"
						/>
					</Link>
				</li>
				<li>
					<div
						aria-disabled="true"
						className="flex min-h-20 items-center justify-between gap-4 rounded-2xl bg-panel px-4 py-4 opacity-60"
					>
						<span className="flex min-w-0 flex-col gap-1">
							<span className="font-semibold text-base leading-6">
								{t.inscription.particulier}
							</span>
							<span className="text-muted-foreground">
								{t.inscription.particulierAide}
							</span>
						</span>
						<Badge>{t.inscription.bientot}</Badge>
					</div>
				</li>
			</ul>
		</div>
	);
}

export function SignInLink() {
	return (
		<p className="text-muted-foreground">
			{t.inscription.dejaUnCompte}{" "}
			<Link
				href="/sign-in"
				className="font-medium text-primary-text underline-offset-4 hover:underline"
			>
				{t.inscription.seConnecter}
			</Link>
		</p>
	);
}
