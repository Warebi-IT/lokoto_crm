export type AgencyRole = "GERANT" | "EMPLOYE";

export const AGENCY_ROLE_LABEL: Record<AgencyRole, string> = {
	GERANT: "Gérant",
	EMPLOYE: "Employé",
};

const EVERYONE: readonly AgencyRole[] = ["GERANT", "EMPLOYE"];
const MANAGER: readonly AgencyRole[] = ["GERANT"];

export const PERMISSIONS = {
	"profile.update": EVERYONE,
	"catalog.view": EVERYONE,
	"reservation.request": EVERYONE,
	"reservation.manage": EVERYONE,
	"client.write": EVERYONE,
	"client.blacklist": MANAGER,
	"client.verify": EVERYONE,
	"client.delete": MANAGER,
	"reservation.confirm": EVERYONE,
	"contract.checkOut": EVERYONE,
	"contract.checkIn": EVERYONE,
	"contract.delete": MANAGER,
	"contract.closeDispute": MANAGER,
	"contract.waiveDeposit": MANAGER,
	"payment.record": EVERYONE,
	"payment.amend": MANAGER,
	"invoice.approvePenalty": MANAGER,
	"invoice.charge": EVERYONE,
	"invoice.cancelOrDiscount": MANAGER,
	"vehicle.view": EVERYONE,
	"vehicle.write": MANAGER,
	"vehicle.maintenance": EVERYONE,
	"tariff.write": MANAGER,
	"team.manage": MANAGER,
	"agency.manage": MANAGER,
	"revenue.view": MANAGER,
	"audit.view": MANAGER,
} as const satisfies Record<string, readonly AgencyRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function agencyRole(role: string | null | undefined): AgencyRole | null {
	if (role === "owner" || role === "admin") return "GERANT";
	if (role === "member") return "EMPLOYE";
	return null;
}

export function can(
	role: string | null | undefined,
	permission: Permission,
): boolean {
	const agency = agencyRole(role);
	if (!agency) return false;

	return (PERMISSIONS[permission] as readonly AgencyRole[]).includes(agency);
}
