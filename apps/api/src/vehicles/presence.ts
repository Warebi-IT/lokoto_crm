import {
	type RentalContractStatus,
	RentalContractStatus as RentalStatus,
	type VehicleStatus,
	VehicleStatus as VehicleStatusEnum,
} from "@crm/db";

export const ON_ROAD_STATUSES: RentalContractStatus[] = [
	RentalStatus.ACTIVE,
	RentalStatus.LATE,
];

export type Presence =
	| "ON_SITE"
	| "RENTED"
	| "MAINTENANCE"
	| "OUT_OF_SERVICE"
	| "STOLEN";

export function presenceOf(status: VehicleStatus, onRoad: boolean): Presence {
	if (status === VehicleStatusEnum.STOLEN) return "STOLEN";
	if (onRoad || status === VehicleStatusEnum.RENTED) return "RENTED";
	if (status === VehicleStatusEnum.MAINTENANCE) return "MAINTENANCE";
	if (status === VehicleStatusEnum.OUT_OF_SERVICE) return "OUT_OF_SERVICE";
	return "ON_SITE";
}

export type PresenceCounts = {
	total: number;
	onSite: number;
	rented: number;
	maintenance: number;
	outOfService: number;
	stolen: number;
};

const KEYS: Record<Presence, keyof Omit<PresenceCounts, "total">> = {
	ON_SITE: "onSite",
	RENTED: "rented",
	MAINTENANCE: "maintenance",
	OUT_OF_SERVICE: "outOfService",
	STOLEN: "stolen",
};

export function countPresence(states: Presence[]): PresenceCounts {
	const counts: PresenceCounts = {
		total: states.length,
		onSite: 0,
		rented: 0,
		maintenance: 0,
		outOfService: 0,
		stolen: 0,
	};
	for (const state of states) counts[KEYS[state]] += 1;
	return counts;
}
