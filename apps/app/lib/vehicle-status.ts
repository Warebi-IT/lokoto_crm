import Car from "@carbon/icons-react/es/Car";
import CheckmarkFilled from "@carbon/icons-react/es/CheckmarkFilled";
import EventSchedule from "@carbon/icons-react/es/EventSchedule";
import Misuse from "@carbon/icons-react/es/Misuse";
import Security from "@carbon/icons-react/es/Security";
import Tools from "@carbon/icons-react/es/Tools";
import type { CarbonIcon } from "@crm/ui/components/icon";
import type { StatusTone } from "@crm/ui/components/status-indicator";

const PRESENTATION: Record<string, { tone: StatusTone; icon: CarbonIcon }> = {
	AVAILABLE: { tone: "success", icon: CheckmarkFilled },
	RESERVED: { tone: "info", icon: EventSchedule },
	RENTED: { tone: "info", icon: Car },
	MAINTENANCE: { tone: "warning", icon: Tools },
	OUT_OF_SERVICE: { tone: "neutral", icon: Misuse },
	STOLEN: { tone: "error", icon: Security },
};

export function vehicleStatusTone(status: string): StatusTone {
	return PRESENTATION[status]?.tone ?? "neutral";
}

export function vehicleStatusIcon(status: string): CarbonIcon | undefined {
	return PRESENTATION[status]?.icon;
}
