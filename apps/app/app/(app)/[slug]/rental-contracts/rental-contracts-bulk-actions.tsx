"use client";

import TrashCan from "@carbon/icons-react/es/TrashCan";
import {
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
} from "@crm/ui/components/dropdown-menu";
import { formatCount } from "@crm/ui/lib/format";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
	BulkActionsMenu,
	BulkDeleteDialog,
	BulkOwnerMenu,
	reportBulk,
} from "@/components/crm/bulk-actions";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import { usePermission } from "@/lib/use-permission";

function contracts(count: number): string {
	return formatCount(count, "contrat");
}

export function RentalContractsBulkActions({
	ids,
	onDone,
}: {
	ids: string[];
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const users = useQuery(trpc.users.list.queryOptions());
	const [confirming, setConfirming] = useState(false);
	const mayDelete = usePermission("contract.delete");

	const onError = (error: { message: string }) => toast.error(error.message);

	const assignOwner = useMutation(
		trpc.rentalContracts.bulkAssignOwner.mutationOptions({
			onSuccess: async (result) => {
				await cache.rentalContract();
				reportBulk(result, (count) =>
					t.rentalContracts.reassigned(contracts(count)),
				);
				onDone();
			},
			onError,
		}),
	);

	const remove = useMutation(
		trpc.rentalContracts.bulkDelete.mutationOptions({
			onSuccess: async (result, variables) => {
				await cache.removedMany({ kind: "rentalContract", ids: variables.ids });
				reportBulk(result, (count) =>
					t.rentalContracts.bulkDeleted(contracts(count)),
				);
				setConfirming(false);
				onDone();
			},
			onError,
		}),
	);

	const pending = assignOwner.isPending || remove.isPending;

	return (
		<>
			<BulkActionsMenu pending={pending}>
				<BulkOwnerMenu
					users={users.data ?? []}
					onSelect={(ownerId) =>
						ownerId && assignOwner.mutate({ ids, ownerId })
					}
				/>
				{mayDelete ? (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuGroup>
							<DropdownMenuItem
								variant="destructive"
								onSelect={() => setConfirming(true)}
							>
								<TrashCan />
								{t.rentalContracts.supprimer}
							</DropdownMenuItem>
						</DropdownMenuGroup>
					</>
				) : null}
			</BulkActionsMenu>

			<BulkDeleteDialog
				open={confirming}
				onOpenChange={setConfirming}
				title={t.rentalContracts.confirmDelete(contracts(ids.length))}
				description={t.rentalContracts.leursPaiementsIncidentsEtEtatsDes}
				onConfirm={() => remove.mutate({ ids })}
			/>
		</>
	);
}
