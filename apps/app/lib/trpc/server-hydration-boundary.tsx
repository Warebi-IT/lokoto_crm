"use client";

import {
	type DehydratedState,
	HydrationBoundary,
	hydrate,
	useQueryClient,
} from "@tanstack/react-query";
import type { ReactNode } from "react";

export function ServerHydrationBoundary({
	state,
	children,
}: {
	state: DehydratedState;
	children: ReactNode;
}) {
	const queryClient = useQueryClient();
	if (typeof window === "undefined") hydrate(queryClient, state);

	return <HydrationBoundary state={state}>{children}</HydrationBoundary>;
}
