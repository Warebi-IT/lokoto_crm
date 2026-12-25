import CheckmarkFilled from "@carbon/icons-react/es/CheckmarkFilled";
import CloseOutline from "@carbon/icons-react/es/CloseOutline";
import Edit from "@carbon/icons-react/es/Edit";
import Send from "@carbon/icons-react/es/Send";
import type { CarbonIcon } from "@crm/ui/components/icon";
import type { StatusTone } from "@crm/ui/components/status-indicator";

const PRESENTATION: Record<string, { tone: StatusTone; icon: CarbonIcon }> = {
	DRAFT: { tone: "neutral", icon: Edit },
	ISSUED: { tone: "info", icon: Send },
	PAID: { tone: "success", icon: CheckmarkFilled },
	CANCELLED: { tone: "neutral", icon: CloseOutline },
};

export function invoiceTone(status: string): StatusTone {
	return PRESENTATION[status]?.tone ?? "neutral";
}

export function invoiceIcon(status: string): CarbonIcon | undefined {
	return PRESENTATION[status]?.icon;
}
