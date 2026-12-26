"use client";

import Copy from "@carbon/icons-react/es/Copy";
import { Button } from "@crm/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@crm/ui/components/card";
import { Icon } from "@crm/ui/components/icon";
import { Skeleton } from "@crm/ui/components/skeleton";
import { Spinner } from "@crm/ui/components/spinner";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { dayInAppZone, formatDay } from "@crm/ui/lib/format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { useTRPC } from "@/lib/trpc/client";
import { copyInvitationLink } from "./invite-dialog";

export function PendingInvitations() {
	const trpc = useTRPC();
	const queryClient = useQueryClient();
	const invitations = useQuery(trpc.team.invitations.queryOptions());

	const refresh = () =>
		queryClient.invalidateQueries({
			queryKey: trpc.team.invitations.queryKey(),
		});

	const resend = useMutation(
		trpc.team.resend.mutationOptions({
			onSuccess: async () => {
				await refresh();
				toast.success(t.team.renvoyee);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const cancel = useMutation(
		trpc.team.cancel.mutationOptions({
			onSuccess: async () => {
				await refresh();
				toast.success(t.team.annulee);
			},
			onError: (error) => toast.error(error.message),
		}),
	);

	const busy = resend.isPending || cancel.isPending;

	return (
		<Card>
			<CardHeader>
				<CardTitle>{t.team.enAttente}</CardTitle>
				<CardDescription>{t.team.enAttenteAide}</CardDescription>
			</CardHeader>
			<CardContent>
				{invitations.isPending ? (
					<Skeleton className="h-12 w-full" />
				) : invitations.isError ? (
					<div className="flex flex-wrap items-center gap-4">
						<p>{t.team.chargementImpossible}</p>
						<Button variant="outline" onClick={() => invitations.refetch()}>
							{t.team.reessayer}
						</Button>
					</div>
				) : invitations.data.length === 0 ? (
					<p className="text-muted-foreground">{t.team.aucuneEnAttente}</p>
				) : (
					<ul className="flex flex-col divide-y divide-border">
						{invitations.data.map((invitation) => (
							<li
								key={invitation.id}
								className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
							>
								<div className="flex min-w-0 flex-col gap-1">
									<span className="truncate font-medium">
										{invitation.email}
									</span>
									<span className="flex flex-wrap items-center gap-2 text-muted-foreground">
										{t.team.roleName(invitation.role)}
										{invitation.expired ? (
											<StatusIndicator tone="warning" label={t.team.expiree} />
										) : (
											<span className="font-numeric">
												{t.team.expireLe(
													formatDay(
														dayInAppZone(new Date(invitation.expiresAt)),
													),
												)}
											</span>
										)}
									</span>
								</div>
								<div className="flex flex-wrap gap-2">
									<Button
										variant="ghost"
										size="icon"
										onClick={() => copyInvitationLink(invitation.link)}
									>
										<Icon icon={Copy} />
										<span className="sr-only">{t.team.copierLeLien}</span>
									</Button>
									<Button
										variant="outline"
										disabled={busy}
										onClick={() => resend.mutate({ id: invitation.id })}
									>
										{resend.isPending &&
										resend.variables?.id === invitation.id ? (
											<Spinner data-icon="inline-start" />
										) : null}
										{t.team.renvoyer}
									</Button>
									<Button
										variant="ghost"
										disabled={busy}
										aria-label={t.team.annulerInvitation(invitation.email)}
										onClick={() => cancel.mutate({ id: invitation.id })}
									>
										{t.team.annuler}
									</Button>
								</div>
							</li>
						))}
					</ul>
				)}
			</CardContent>
		</Card>
	);
}
