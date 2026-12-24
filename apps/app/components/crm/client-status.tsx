import type { ClientStatus, ClientVerification } from "@crm/db/enums";
import {
	StatusIndicator,
	type StatusTone,
} from "@crm/ui/components/status-indicator";
import { t } from "@/lib/i18n";

const VERIFICATION_TONE: Record<ClientVerification, StatusTone> = {
	UNVERIFIED: "warning",
	VERIFIED: "success",
	REJECTED: "error",
};

export function ClientStatusIndicator({
	status,
	verification,
}: {
	status: ClientStatus;
	verification: ClientVerification;
}) {
	return status === "SUSPENDED" ? (
		<StatusIndicator tone="error" label={t.clients.suspendu} />
	) : (
		<StatusIndicator
			tone={VERIFICATION_TONE[verification]}
			label={t.clients.verifications[verification]}
		/>
	);
}
