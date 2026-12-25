import "server-only";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { AppRouter } from "api/app-router";
import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { API_URL } from "@/lib/env";
import { t } from "@/lib/i18n";

export async function publicAgencyMetadata(slug: string): Promise<Metadata> {
	"use cache";
	cacheLife("minutes");

	const client = createTRPCClient<AppRouter>({
		links: [httpBatchLink({ url: `${API_URL}/api/trpc` })],
	});

	try {
		const { agency } = await client.publicBooking.agency.query({ slug });
		const description = t.publicPage.descriptionPartage(agency.name);
		return {
			title: { absolute: agency.name },
			description,
			openGraph: { title: agency.name, description, type: "website" },
			robots: { index: true, follow: true },
		};
	} catch {
		return { title: t.publicPage.titre, robots: { index: false } };
	}
}
