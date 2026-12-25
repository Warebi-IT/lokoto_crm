export const PIECES = [
	"ID_CARD",
	"DRIVERS_LICENSE",
	"PROOF_OF_ADDRESS",
] as const;
const REQUIRED = new Set<string>(["ID_CARD", "DRIVERS_LICENSE"]);

export type Piece = (typeof PIECES)[number];
export type PieceState = "received" | "numberOnly" | "missing" | "optional";

export function pieceStates(contact: {
	verification: string;
	documents: { type: string }[];
	identityDocumentNumber?: string | null;
	licenseNumber?: string | null;
}): Record<Piece, PieceState> {
	const received = new Set(contact.documents.map((document) => document.type));
	const verified = contact.verification === "VERIFIED";
	const numbers: Record<Piece, string | null | undefined> = {
		ID_CARD: contact.identityDocumentNumber,
		DRIVERS_LICENSE: contact.licenseNumber,
		PROOF_OF_ADDRESS: null,
	};
	return Object.fromEntries(
		PIECES.map((piece) => {
			const state: PieceState = received.has(piece)
				? "received"
				: !REQUIRED.has(piece)
					? "optional"
					: verified && numbers[piece]
						? "numberOnly"
						: "missing";
			return [piece, state];
		}),
	) as Record<Piece, PieceState>;
}
