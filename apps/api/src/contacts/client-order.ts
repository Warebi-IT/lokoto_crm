import { RentalContractStatus } from "@crm/db";

export const ORDER_STATUSES = [
	RentalContractStatus.LATE,
	RentalContractStatus.ACTIVE,
	RentalContractStatus.DRAFT,
	RentalContractStatus.RESERVED,
] as const;

type Contract = {
	status: RentalContractStatus;
	startDate: Date;
	endDate: Date;
	createdAt: Date;
};

export type ClientPlace = { rank: number; at: number };

const OTHERS: ClientPlace = { rank: 5, at: 0 };

function sameDay(a: Date, b: Date): boolean {
	return a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
}

function placeOf(contract: Contract, now: Date): ClientPlace {
	switch (contract.status) {
		case RentalContractStatus.LATE:
			return { rank: 0, at: contract.endDate.getTime() };
		case RentalContractStatus.ACTIVE:
			return sameDay(contract.endDate, now)
				? { rank: 1, at: contract.endDate.getTime() }
				: { rank: 3, at: contract.endDate.getTime() };
		case RentalContractStatus.RESERVED:
			return sameDay(contract.startDate, now)
				? { rank: 1, at: contract.startDate.getTime() }
				: { rank: 4, at: contract.startDate.getTime() };
		case RentalContractStatus.DRAFT:
			return { rank: 2, at: contract.createdAt.getTime() };
		default:
			return OTHERS;
	}
}

export function clientPlace(contracts: Contract[], now: Date): ClientPlace {
	return contracts.reduce<ClientPlace>((best, contract) => {
		const place = placeOf(contract, now);
		return place.rank < best.rank ||
			(place.rank === best.rank && place.at < best.at)
			? place
			: best;
	}, OTHERS);
}

export function compareClients(
	a: { place: ClientPlace; name: string },
	b: { place: ClientPlace; name: string },
): number {
	return (
		a.place.rank - b.place.rank ||
		a.place.at - b.place.at ||
		a.name.localeCompare(b.name, "fr", { sensitivity: "base" })
	);
}
