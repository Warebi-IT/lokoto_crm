"use client";

import { SimpleTable, SimpleTableRow } from "@crm/ui/components/simple-table";
import { Spinner } from "@crm/ui/components/spinner";
import { TableCell } from "@crm/ui/components/table";
import { formatMoney } from "@crm/ui/lib/format";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { usePermission } from "@/lib/use-permission";
import { type Category, CategorySheet } from "./category-sheet";

const COLUMNS = [
	{ id: "name", header: t.fleet.nom },
	{ id: "rate", header: t.fleet.tarifJournalier, align: "right" as const },
	{ id: "deposit", header: t.fleet.caution, align: "right" as const },
	{ id: "mileage", header: t.fleet.kilometres, align: "right" as const },
	{ id: "count", header: t.fleet.nombreDeVehicules, align: "right" as const },
];

export function CategoriesTable() {
	const trpc = useTRPC();
	const mayEdit = usePermission("tariff.write");
	const categories = useQuery(trpc.vehicleCategories.list.queryOptions());
	const [editing, setEditing] = useState<Category | null>(null);

	if (!categories.data) {
		return (
			<div className="flex flex-1 justify-center py-12">
				<Spinner />
			</div>
		);
	}

	if (categories.data.length === 0) {
		return (
			<p className="text-muted-foreground text-sm">{t.fleet.aucuneCategorie}</p>
		);
	}

	return (
		<>
			<SimpleTable columns={COLUMNS}>
				{categories.data.map((category) => (
					<SimpleTableRow
						key={category.id}
						clickable={mayEdit}
						onClick={mayEdit ? () => setEditing(category) : undefined}
					>
						<TableCell className="px-4">
							<div className="font-medium">{category.name}</div>
							{category.description ? (
								<div className="text-muted-foreground">
									{category.description}
								</div>
							) : null}
						</TableCell>
						<TableCell className="px-4 text-right font-numeric">
							{formatMoney(category.dailyRateCents, category.currency)}
						</TableCell>
						<TableCell className="px-4 text-right font-numeric">
							{formatMoney(category.depositAmountCents, category.currency)}
						</TableCell>
						<TableCell className="px-4 text-right font-numeric">
							{category.mileageIncludedPerDay ?? t.fleet.illimite}
						</TableCell>
						<TableCell className="px-4 text-right font-numeric">
							{category.vehicleCount}
						</TableCell>
					</SimpleTableRow>
				))}
			</SimpleTable>
			{editing ? (
				<CategorySheet
					key={editing.id}
					category={editing}
					open
					onOpenChange={(open) => {
						if (!open) setEditing(null);
					}}
				/>
			) : null}
		</>
	);
}
