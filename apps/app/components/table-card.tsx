import {
	Card,
	CardHeader,
	CardPanel,
	CardPanelEmpty,
	CardTitle,
} from "@crm/ui/components/card";
import {
	SimpleTable,
	type SimpleTableColumn,
} from "@crm/ui/components/simple-table";
import type { ReactNode } from "react";

export function TableCard({
	title,
	columns,
	empty,
	isEmpty,
	children,
}: {
	title: string;
	columns: SimpleTableColumn[];
	empty: string;
	isEmpty: boolean;
	children: ReactNode;
}) {
	return (
		<Card className="min-w-0">
			<CardHeader>
				<CardTitle>{title}</CardTitle>
			</CardHeader>
			<CardPanel>
				{isEmpty ? (
					<CardPanelEmpty>{empty}</CardPanelEmpty>
				) : (
					<SimpleTable variant="panel" surface="page" columns={columns}>
						{children}
					</SimpleTable>
				)}
			</CardPanel>
		</Card>
	);
}
