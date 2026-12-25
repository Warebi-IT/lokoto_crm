import "server-only";
import { dehydrate } from "@tanstack/react-query";
import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { getServerQueryClient, getServerTrpc } from "./server";
import { ServerHydrationBoundary } from "./server-hydration-boundary";

export async function HydrateClient({ children }: { children: ReactNode }) {
	const queryClient = getServerQueryClient();
	await queryClient
		.fetchQuery(getServerTrpc().workspace.get.queryOptions())
		.catch((error: unknown) => {
			unstable_rethrow(error);
			return null;
		});

	return (
		<ServerHydrationBoundary state={dehydrate(queryClient)}>
			{children}
		</ServerHydrationBoundary>
	);
}
