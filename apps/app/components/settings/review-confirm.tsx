"use client";

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@crm/ui/components/alert-dialog";
import { t } from "@/lib/i18n";

export function ReviewConfirm({
	open,
	onOpenChange,
	message,
	onConfirm,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	message: string;
	onConfirm: () => void;
}) {
	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t.verification.revueTitre}</AlertDialogTitle>
					<AlertDialogDescription>{message}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t.verification.revueAnnuler}</AlertDialogCancel>
					<AlertDialogAction onClick={onConfirm}>
						{t.verification.revueConfirmer}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
