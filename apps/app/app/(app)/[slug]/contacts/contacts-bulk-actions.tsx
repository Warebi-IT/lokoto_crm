"use client";

import Renew from "@carbon/icons-react/es/Renew";
import TrashCan from "@carbon/icons-react/es/TrashCan";
import {
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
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

function contacts(count: number): string {
	return formatCount(count, "client");
}

export function ContactsBulkActions({
	ids,
	onDone,
}: {
	ids: string[];
	onDone: () => void;
}) {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const [confirming, setConfirming] = useState(false);
	const mayDelete = usePermission("client.delete");

	const onError = (error: { message: string }) => toast.error(error.message);

	const enrich = useMutation(
		trpc.contacts.bulkEnrich.mutationOptions({
			onSuccess: async (result) => {
				await cache.contact();
				reportBulk(result, (count) => t.contacts.enriching(contacts(count)));
				onDone();
			},
			onError,
		}),
	);

	const remove = useMutation(
		trpc.contacts.bulkDelete.mutationOptions({
			onSuccess: async (result, variables) => {
				await cache.removedMany({ kind: "contact", ids: variables.ids });
				reportBulk(result, (count) => t.contacts.bulkDeleted(contacts(count)));
				setConfirming(false);
				onDone();
			},
			onError,
		}),
	);

	const pending = enrich.isPending || remove.isPending;

	return (
		<>
			<BulkActionsMenu pending={pending}>
				<DropdownMenuGroup>
					<DropdownMenuItem onSelect={() => enrich.mutate({ ids })}>
						<Renew />
						{t.contacts.actualiserLesInformations}
					</DropdownMenuItem>
				</DropdownMenuGroup>
				{mayDelete ? (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuGroup>
							<DropdownMenuItem
								variant="destructive"
								onSelect={() => setConfirming(true)}
							>
								<TrashCan />
								{t.contacts.supprimer}
							</DropdownMenuItem>
						</DropdownMenuGroup>
					</>
				) : null}
			</BulkActionsMenu>

			<BulkDeleteDialog
				open={confirming}
				onOpenChange={setConfirming}
				title={t.contacts.confirmDelete(contacts(ids.length))}
				description={t.contacts.leursAdressesEMailSerontExclues}
				onConfirm={() => remove.mutate({ ids })}
			/>
		</>
	);
}
