"use client";

import { Button } from "@crm/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@crm/ui/components/card";
import { Spinner } from "@crm/ui/components/spinner";
import {
	StatusIndicator,
	type StatusTone,
} from "@crm/ui/components/status-indicator";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { useCrmCache } from "@/lib/trpc/cache";
import { useTRPC } from "@/lib/trpc/client";
import { usePermission } from "@/lib/use-permission";

const TONE: Record<keyof typeof t.verification.statut, StatusTone> = {
	NON_DEMANDEE: "neutral",
	EN_ATTENTE: "info",
	VALIDEE: "success",
	SUSPENDUE: "error",
};

export function VerificationCard() {
	const trpc = useTRPC();
	const cache = useCrmCache();
	const mayManage = usePermission("agency.manage");
	const workspace = useQuery(trpc.workspace.get.queryOptions());

	const request = useMutation(
		trpc.workspace.requestVerification.mutationOptions({
			onSuccess: async () => {
				await cache.workspace();
				toast.success(t.verification.demandee);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	if (!workspace.data) return null;

	const {
		verificationStatus: status,
		verificationReason,
		verificationMissing,
	} = workspace.data;
	const missing = verificationMissing.map(
		(field) => t.verification.champs[field],
	);
	const mayRequest =
		mayManage && status === "NON_DEMANDEE" && missing.length === 0;

	return (
		<Card>
			<CardHeader>
				<CardTitle>{t.verification.titre}</CardTitle>
				<CardDescription>{t.verification.description}</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col items-start gap-4">
				<StatusIndicator
					tone={TONE[status]}
					label={t.verification.statut[status]}
				/>
				<p className="text-muted-foreground">
					{t.verification.explication[status]}
				</p>
				{verificationReason ? (
					<div className="flex flex-col gap-1 rounded-lg bg-muted p-4">
						<span className="font-medium">{t.verification.motif}</span>
						<span>{verificationReason}</span>
					</div>
				) : null}
				{status === "NON_DEMANDEE" && missing.length > 0 ? (
					<p>
						{t.verification.manque} {missing.join(", ")}.
					</p>
				) : null}
				{status === "NON_DEMANDEE" && mayManage ? (
					<Button
						type="button"
						disabled={!mayRequest || request.isPending}
						onClick={() => request.mutate()}
					>
						{request.isPending ? <Spinner data-icon="inline-start" /> : null}
						{t.verification.demander}
					</Button>
				) : null}
			</CardContent>
		</Card>
	);
}
