"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { FieldsSheetHost } from "@/components/crm/fields/fields-sheet";
import { CancelReasonDialog } from "@/components/crm/status-change";
import { useWorkspaceUrl } from "@/lib/use-workspace-url";
import { recordPagePath, useRecordStack } from "./record-stack";

export function RecordSheetHost() {
	const { top } = useRecordStack();
	const router = useRouter();
	const workspaceUrl = useWorkspaceUrl();
	const page = top ? recordPagePath(top) : null;

	useEffect(() => {
		if (page) router.replace(workspaceUrl(page));
	}, [page, router, workspaceUrl]);

	return (
		<>
			<FieldsSheetHost />
			<CancelReasonDialog />
		</>
	);
}
