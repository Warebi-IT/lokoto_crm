"use client";

import {
	Alert,
	AlertAction,
	AlertDescription,
	AlertTitle,
} from "@crm/ui/components/alert";
import { Button } from "@crm/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";

export function PendingRequests() {
	const trpc = useTRPC();
	const pathname = usePathname();
	const pending = useQuery(trpc.rentalContracts.pending.queryOptions());

	if (!pending.data || pending.data.count === 0) return null;

	const { count, overdue } = pending.data;

	return (
		<Alert variant={overdue > 0 ? "critical" : "default"}>
			<AlertTitle>{t.bookings.demandesATraiter(count)}</AlertTitle>
			{overdue > 0 ? (
				<AlertDescription>{t.bookings.dontEnRetard(overdue)}</AlertDescription>
			) : null}
			<AlertAction>
				<Button asChild variant="outline" size="xs">
					<Link href={`${pathname}?status=DRAFT`}>{t.bookings.voir}</Link>
				</Button>
			</AlertAction>
		</Alert>
	);
}
