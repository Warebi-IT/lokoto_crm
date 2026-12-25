import { notFound, unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AppHeader, AppHeaderFallback } from "@/components/app-header";
import { AppIconRail, AppIconRailFallback } from "@/components/app-icon-rail";
import { QuickSwitcher } from "@/components/crm/quick-switcher";
import { RecordSheetHost } from "@/components/crm/record-sheet/record-sheet-host";
import { MobileNavProvider } from "@/components/mobile-nav";
import { t } from "@/lib/i18n";
import { requireMailboxAccess } from "@/lib/session";
import { HydrateClient } from "@/lib/trpc/hydrate";
import { getServerQueryClient, getServerTrpc } from "@/lib/trpc/server";

export default function AppLayout({
	children,
	params,
}: LayoutProps<"/[slug]">) {
	return (
		<MobileNavProvider>
			<a
				href="#contenu"
				className="sr-only z-50 rounded-full bg-primary px-4 py-2 font-medium text-primary-foreground text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
			>
				{t.navigation.allerAuContenu}
			</a>
			<div className="isolate flex h-svh">
				<Suspense fallback={<AppIconRailFallback />}>
					<Rail />
				</Suspense>

				<div className="flex min-w-0 flex-1 flex-col">
					<Suspense fallback={<AppHeaderFallback />}>
						<WorkspaceHeader params={params} />
					</Suspense>

					<div className="flex min-h-0 flex-1 pb-bottom-nav md:pb-0">
						<span id="contenu" tabIndex={-1} className="sr-only" />
						{children}
					</div>
				</div>

				<Suspense fallback={null}>
					<HydrateClient>
						<RecordSheetHost />
					</HydrateClient>
				</Suspense>

				<Suspense fallback={null}>
					<HydrateClient>
						<QuickSwitcher />
					</HydrateClient>
				</Suspense>
			</div>
		</MobileNavProvider>
	);
}

async function WorkspaceHeader({
	params,
}: Pick<LayoutProps<"/[slug]">, "params">) {
	await connection();
	const workspacePromise = getServerQueryClient()
		.fetchQuery(getServerTrpc().workspace.get.queryOptions())
		.catch((error: unknown) => {
			unstable_rethrow(error);
			return null;
		});
	const [{ user }, { slug }, workspace] = await Promise.all([
		requireMailboxAccess(),
		params,
		workspacePromise,
	]);

	if (workspace && workspace.slug !== slug) notFound();

	return (
		<HydrateClient>
			<AppHeader
				user={{
					name: user.name,
					email: user.email,
					image: user.image ?? null,
				}}
			/>
		</HydrateClient>
	);
}

async function Rail() {
	await connection();
	const { user } = await requireMailboxAccess();
	await getServerQueryClient()
		.fetchQuery(getServerTrpc().rentalContracts.pending.queryOptions())
		.catch((error: unknown) => {
			unstable_rethrow(error);
			return null;
		});

	return (
		<HydrateClient>
			<AppIconRail
				user={{ name: user.name, email: user.email, image: user.image ?? null }}
			/>
		</HydrateClient>
	);
}
