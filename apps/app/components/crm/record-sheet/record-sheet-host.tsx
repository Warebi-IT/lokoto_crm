"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FieldsSheetHost } from "@/components/crm/fields/fields-sheet";
import { CancelReasonDialog } from "@/components/crm/status-change";
import { DetailSheet } from "@/components/detail-sheet";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { ContactSheet } from "./contact-sheet";
import {
	type RecordRef,
	recordKey,
	recordPagePath,
	useRecordStack,
} from "./record-stack";
import { VehicleSheet } from "./vehicle-sheet";

export function RecordSheetHost() {
	const { stack, top, closeAll } = useRecordStack();
	const router = useRouter();
	const workspaceUrl = useWorkspaceUrl();
	const page = top ? recordPagePath(top) : null;

	useEffect(() => {
		if (page) router.replace(workspaceUrl(page));
	}, [page, router, workspaceUrl]);

	const [shown, setShown] = useState<RecordRef | null>(top);
	if (top && (!shown || recordKey(shown) !== recordKey(top))) {
		setShown(top);
	}

	return (
		<>
			<DetailSheet
				open={stack.length > 0 && !page}
				onOpenChange={(next) => {
					if (!next) closeAll();
				}}
			>
				{shown?.kind === "contact" ? (
					<ContactSheet key={recordKey(shown)} contactId={shown.id} />
				) : null}

				{shown?.kind === "vehicle" ? (
					<VehicleSheet key={recordKey(shown)} vehicleId={shown.id} />
				) : null}
			</DetailSheet>

			<FieldsSheetHost />

			<CancelReasonDialog />
		</>
	);
}
