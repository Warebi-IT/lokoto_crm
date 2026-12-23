import type { Prisma } from "@crm/db";

interface Priced {
	dailyRate: Prisma.Decimal | null;
	currency: string;
	category: { dailyRate: Prisma.Decimal; currency: string } | null;
}

export function effectiveRate(vehicle: Priced): {
	dailyRate: Prisma.Decimal | null;
	currency: string;
	rateInherited: boolean;
} {
	if (vehicle.dailyRate || !vehicle.category) {
		return {
			dailyRate: vehicle.dailyRate,
			currency: vehicle.currency,
			rateInherited: false,
		};
	}

	return {
		dailyRate: vehicle.category.dailyRate,
		currency: vehicle.category.currency,
		rateInherited: true,
	};
}
