import Bus from "@carbon/icons-react/es/Bus";
import Car from "@carbon/icons-react/es/Car";
import CheckmarkFilled from "@carbon/icons-react/es/CheckmarkFilled";
import DeliveryTruck from "@carbon/icons-react/es/DeliveryTruck";
import EventSchedule from "@carbon/icons-react/es/EventSchedule";
import Misuse from "@carbon/icons-react/es/Misuse";
import Scooter from "@carbon/icons-react/es/Scooter";
import ScooterFront from "@carbon/icons-react/es/ScooterFront";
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

const TYPE_ICON: Record<string, CarbonIcon> = {
	CAR: Car,
	MOTORCYCLE: ScooterFront,
	SCOOTER: Scooter,
	TRUCK: DeliveryTruck,
	MINIBUS: Bus,
};

export function vehicleStatusTone(status: string): StatusTone {
	return PRESENTATION[status]?.tone ?? "neutral";
}

export function vehicleStatusIcon(status: string): CarbonIcon | undefined {
	return PRESENTATION[status]?.icon;
}

export function vehicleTypeIcon(type: string | null | undefined): CarbonIcon {
	return (type ? TYPE_ICON[type] : undefined) ?? Car;
}
