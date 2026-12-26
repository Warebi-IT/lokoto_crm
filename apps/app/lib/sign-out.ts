"use client";

import { signOut } from "@crm/auth/client";
import { toast } from "sonner";
import { t } from "@/lib/i18n";

export async function signOutAndRedirect(to = "/sign-in") {
	const { error } = await signOut();

	if (error) {
		toast.error(error.message ?? t.common.laDeconnexionAEchoue);
		return;
	}

	window.location.assign(to);
}
