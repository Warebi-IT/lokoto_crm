export const ROLE_LABEL: Record<string, string> = {
	owner: "Propriétaire",
	admin: "Gérant",
	member: "Employé",
};

export const roleLabel = (role: string | null | undefined): string =>
	ROLE_LABEL[role ?? "member"] ?? "Employé";

export const INVITATION_PENDING_MESSAGE =
	"Une invitation est déjà en attente pour cette adresse. Renvoyez-la plutôt.";
export const ALREADY_IN_TEAM_MESSAGE =
	"Cette personne fait déjà partie de votre équipe.";
export const INVITATION_QUOTA_MESSAGE =
	"Vous avez envoyé 20 invitations aujourd’hui. Réessayez demain.";
export const INVITATION_NOT_FOUND_MESSAGE = "Cette invitation n’existe pas.";
export const INVITATION_CLOSED_MESSAGE =
	"Cette invitation n’est plus en attente.";
export const SELF_REMOVAL_MESSAGE =
	"Vous ne pouvez pas retirer votre propre accès.";
export const LAST_OWNER_MESSAGE =
	"L’agence doit avoir un propriétaire. Désignez-en un autre d’abord.";

export function invitationMail(input: {
	organization: string;
	inviter: string;
	role: string;
	link: string;
}): { subject: string; text: string } {
	return {
		subject: `${input.inviter} vous invite sur Lokoto`,
		text: [
			`${input.inviter} vous invite à rejoindre ${input.organization} sur Lokoto, comme ${roleLabel(input.role).toLowerCase()}.`,
			"",
			`Ouvrez ce lien et connectez-vous avec cette adresse e-mail : ${input.link}`,
			"",
			"L’invitation expire dans 7 jours.",
		].join("\n"),
	};
}
