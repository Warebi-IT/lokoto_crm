import { AuditAction, type Db, OrganizationVerificationStatus } from "@crm/db";
import { runInTenant } from "@crm/db/tenant";
import { recordAudit } from "../audit/audit-log";
import { runAsRole } from "../permissions/actor";

export const DECISIONS = ["VALIDEE", "REFUSEE", "SUSPENDUE"] as const;

export type Decision = (typeof DECISIONS)[number];

export function isDecision(value: string): value is Decision {
	return (DECISIONS as readonly string[]).includes(value);
}

export type AgencySummary = {
	id: string;
	name: string;
	ninea: string | null;
	rccm: string | null;
	verificationStatus: OrganizationVerificationStatus;
};

export async function agencyForVerification(
	db: Db,
	slug: string,
): Promise<AgencySummary | null> {
	return db.organization.findUnique({
		where: { slug },
		select: {
			id: true,
			name: true,
			ninea: true,
			rccm: true,
			verificationStatus: true,
		},
	});
}

const NEXT_STATUS: Record<Decision, OrganizationVerificationStatus> = {
	VALIDEE: OrganizationVerificationStatus.VALIDEE,
	REFUSEE: OrganizationVerificationStatus.NON_DEMANDEE,
	SUSPENDUE: OrganizationVerificationStatus.SUSPENDUE,
};

export async function decideVerification(
	db: Db,
	agency: AgencySummary,
	decision: Decision,
	reason: string | null,
): Promise<OrganizationVerificationStatus> {
	const motive = reason?.trim() || null;

	if (decision === "REFUSEE" && !motive) {
		throw new Error("A refusal needs a reason the agency will read.");
	}

	const next = NEXT_STATUS[decision];

	await db.$transaction(async (tx) => {
		await tx.organization.update({
			where: { id: agency.id },
			data: {
				verificationStatus: next,
				verificationReason: decision === "VALIDEE" ? null : motive,
			},
		});

		await runInTenant(agency.id, () =>
			runAsRole(
				null,
				() =>
					recordAudit(tx, {
						action: AuditAction.VERIFICATION_STATUS_CHANGED,
						entityType: "agency",
						entityId: agency.id,
						entityLabel: agency.name,
						before: { verificationStatus: agency.verificationStatus },
						after: { verificationStatus: next, reason: motive },
					}),
				{ userId: "", name: "Équipe Lokoto" },
			),
		);
	});

	return next;
}
