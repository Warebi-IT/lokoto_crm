"use client";

import Warning from "@carbon/icons-react/es/Warning";
import { Alert, AlertDescription, AlertTitle } from "@crm/ui/components/alert";
import { Button } from "@crm/ui/components/button";
import { Icon } from "@crm/ui/components/icon";
import { useQuery } from "@tanstack/react-query";
import { useOpenRecord } from "@/components/crm/record-sheet/record-stack";
import { LocalDay } from "@/components/local-date-time";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";

const SHOWN = 5;

export function ExpiryBanner() {
	const trpc = useTRPC();
	const openRecord = useOpenRecord();
	const expiring = useQuery(trpc.vehicles.expiring.queryOptions());
	const rows = expiring.data ?? [];

	if (rows.length === 0) return null;

	return (
		<Alert variant="destructive">
			<Icon icon={Warning} />
			<AlertTitle>{t.fleet.echeancesTitre}</AlertTitle>
			<AlertDescription>
				<ul className="flex flex-col items-start gap-1">
					{rows.slice(0, SHOWN).map((row) => (
						<li key={`${row.vehicleId}-${row.field}`}>
							<Button
								variant="link"
								size="sm"
								onClick={() =>
									openRecord({ kind: "vehicle", id: row.vehicleId })
								}
							>
								{row.label}
							</Button>{" "}
							{t.fleet.echeance[row.field]}{" "}
							{row.expired ? t.fleet.echue : t.fleet.expireLe}{" "}
							<LocalDay date={row.expiresAt} />
						</li>
					))}
				</ul>
				{rows.length > SHOWN ? (
					<p>{t.fleet.autres(rows.length - SHOWN)}</p>
				) : null}
			</AlertDescription>
		</Alert>
	);
}
