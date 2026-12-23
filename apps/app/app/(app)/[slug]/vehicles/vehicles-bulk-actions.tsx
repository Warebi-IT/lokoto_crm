"use client";

import TrashCan from "@carbon/icons-react/es/TrashCan";
import {
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from "@crm/ui/components/dropdown-menu";
import { formatCount } from "@crm/ui/lib/format";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
	BulkActionsMenu,
	BulkDeleteDialog,
	reportBulk,
} from "@/components/crm/bulk-actions";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import { usePermission } from "@/lib/use-permission";

const STATUS_OPTIONS = [
	{ value: "AVAILABLE", label: t.vehicles.disponible },
	{ value: "RESERVED", label: t.vehicles.reserve },
	{ value: "RENTED", label: t.vehicles.loue },
	{ value: "MAINTENANCE", label: t.vehicles.entretien },
	{ value: "OUT_OF_SERVICE", label: t.vehicles.horsService },
	{ value: "STOLEN", label: t.vehicles.vole },
] as const;

function vehicles(count: number): string {
	return formatCount(count, "véhicule");
}

export function VehiclesBulkActions({
	ids,
	onDone,
}: {
	ids: string[];
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [confirming, setConfirming] = useState(false);
	const mayDelete = usePermission("vehicle.write");

	const onError = (error: { message: string }) => toast.error(error.message);

	const setStatus = useMutation(
		trpc.vehicles.bulkSetStatus.mutationOptions({
			onSuccess: async (result) => {
				await cache.vehicle();
				reportBulk(result, (count) => t.vehicles.bulkUpdated(vehicles(count)));
				onDone();
			},
			onError,
		}),
	);

	const remove = useMutation(
		trpc.vehicles.bulkDelete.mutationOptions({
			onSuccess: async (result, variables) => {
				await cache.removedMany({ kind: "vehicle", ids: variables.ids });
				reportBulk(result, (count) => t.vehicles.bulkDeleted(vehicles(count)));
				setConfirming(false);
				onDone();
			},
			onError,
		}),
	);

	const pending = setStatus.isPending || remove.isPending;

	return (
		<>
			<BulkActionsMenu pending={pending}>
				<DropdownMenuSub>
					<DropdownMenuSubTrigger>
						{t.vehicles.modifierLeStatut}
					</DropdownMenuSubTrigger>
					<DropdownMenuSubContent className="max-h-72 overflow-y-auto">
						<DropdownMenuGroup>
							{STATUS_OPTIONS.map((option) => (
								<DropdownMenuItem
									key={option.value}
									onSelect={() =>
										setStatus.mutate({ ids, status: option.value })
									}
								>
									{option.label}
								</DropdownMenuItem>
							))}
						</DropdownMenuGroup>
					</DropdownMenuSubContent>
				</DropdownMenuSub>
				{mayDelete ? (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuGroup>
							<DropdownMenuItem
								variant="destructive"
								onSelect={() => setConfirming(true)}
							>
								<TrashCan />
								{t.vehicles.supprimer}
							</DropdownMenuItem>
						</DropdownMenuGroup>
					</>
				) : null}
			</BulkActionsMenu>

			<BulkDeleteDialog
				open={confirming}
				onOpenChange={setConfirming}
				title={t.vehicles.confirmDelete(vehicles(ids.length))}
				description={t.vehicles.leurHistoriqueDeLocationLeursEntretiens}
				onConfirm={() => remove.mutate({ ids })}
			/>
		</>
	);
}
