import { addDays } from "./planning/date-utils";

const LIST_DEFAULTS = {
	q: "",
	page: 1,
	owner: "all",
	vehicle: "all",
	channel: "all",
} as const;

export function homeQueries(today: string) {
	return {
		pending: {
			...LIST_DEFAULTS,
			pageSize: 5,
			status: "DRAFT",
			sort: "createdAt",
			dir: "asc",
		},
		late: {
			...LIST_DEFAULTS,
			pageSize: 10,
			status: "LATE",
			sort: "endDate",
			dir: "asc",
		},
		nextDeparture: {
			...LIST_DEFAULTS,
			pageSize: 1,
			status: "RESERVED",
			sort: "startDate",
			dir: "asc",
		},
		nextReturn: {
			...LIST_DEFAULTS,
			pageSize: 1,
			status: "ACTIVE",
			sort: "endDate",
			dir: "asc",
		},
		day: { startDate: today, endDate: addDays(today, 1) },
	} as const;
}
