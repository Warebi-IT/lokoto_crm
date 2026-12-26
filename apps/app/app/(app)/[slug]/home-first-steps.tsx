"use client";

import ArrowRight from "@carbon/icons-react/es/ArrowRight";
import CheckmarkFilled from "@carbon/icons-react/es/CheckmarkFilled";
import CircleDash from "@carbon/icons-react/es/CircleDash";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { usePermission } from "@/lib/use-permission";
import { useWorkspaceSlug, useWorkspaceUrl } from "@/lib/use-workspace-url";

const STEPS = [
	{ key: "vehicle", path: "/vehicles" },
	{ key: "informations", path: "/settings" },
	{ key: "member", path: "/settings/members" },
	{ key: "miseEnLigne", path: "/settings" },
] as const;

const LABEL = {
	vehicle: t.inscription.premiersPas.etapes.vehicule,
	informations: t.inscription.premiersPas.etapes.informations,
	member: t.inscription.premiersPas.etapes.membre,
	miseEnLigne: t.inscription.premiersPas.etapes.miseEnLigne,
} as const;

const storageKey = (slug: string) => `lokoto:premiers-pas:${slug}`;

export function HomeFirstSteps() {
	const mayManage = usePermission("team.manage");

	return mayManage ? <FirstSteps /> : null;
}

function FirstSteps() {
	const trpc = useTRPC();
	const slug = useWorkspaceSlug();
	const href = useWorkspaceUrl();
	const steps = useQuery(trpc.workspace.firstSteps.queryOptions());
	const [hidden, setHidden] = useState(true);

	useEffect(() => {
		try {
			setHidden(window.localStorage.getItem(storageKey(slug)) === "masque");
		} catch {
			setHidden(false);
		}
	}, [slug]);

	if (hidden || !steps.data) return null;

	const done = STEPS.filter((step) => steps.data[step.key]).length;
	if (done === STEPS.length) return null;

	const hide = () => {
		setHidden(true);
		try {
			window.localStorage.setItem(storageKey(slug), "masque");
		} catch {}
	};

	return (
		<section
			aria-labelledby="home-first-steps"
			className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-4 md:p-6"
		>
			<header className="flex flex-wrap items-center justify-between gap-x-4">
				<div className="flex flex-col">
					<h2 id="home-first-steps" className="font-semibold text-xl leading-8">
						{t.inscription.premiersPas.titre}
					</h2>
					<p className="text-muted-foreground">
						{t.inscription.premiersPas.avancement(done, STEPS.length)}
					</p>
				</div>
				<Button
					variant="ghost"
					onClick={hide}
					aria-label={t.inscription.premiersPas.masquerAide}
				>
					{t.inscription.premiersPas.masquer}
				</Button>
			</header>
			<ol className="grid gap-2 sm:grid-cols-2">
				{STEPS.map((step) => {
					const finished = steps.data[step.key];
					return (
						<li key={step.key}>
							{finished ? (
								<span className="flex min-h-12 items-center gap-2 rounded-lg px-4 text-muted-foreground">
									<Icon
										icon={CheckmarkFilled}
										className="shrink-0 text-primary-text"
									/>
									<span className="line-through">{LABEL[step.key]}</span>
									<span className="sr-only">
										{t.inscription.premiersPas.fait}
									</span>
								</span>
							) : (
								<Link
									href={href(step.path)}
									className="flex min-h-12 items-center gap-2 rounded-lg bg-panel px-4 py-2 font-medium outline-hidden hover:bg-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2"
								>
									<Icon icon={CircleDash} className="shrink-0" />
									<span className="flex-1">{LABEL[step.key]}</span>
									<Icon
										icon={ArrowRight}
										className="shrink-0 text-primary-text"
									/>
								</Link>
							)}
						</li>
					);
				})}
			</ol>
		</section>
	);
}
