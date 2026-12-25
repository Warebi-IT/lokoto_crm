import { type Db, Prisma as PrismaNamespace } from "@crm/db";
import { normalizeCurrency } from "@crm/db/currency";
import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { requireOwned } from "../crm/owned";
import {
	assertWholeAmounts,
	decimalFromCents,
	fromCents,
	parseDate,
	toCents,
} from "../crm/values";
import { ConversionService } from "../currency/conversion.service";
import { BUSINESS_CURRENCY } from "../currency/currency.contracts";
import { fcfaFactor, fcfaRates, toFcfa } from "../currency/fcfa";
import { InjectDatabase } from "../database/database.constants";
import { assertAllowed } from "../permissions/actor";
import type { VehicleChargeCreateInput } from "./vehicle-charges.contracts";

@Injectable()
export class VehicleChargesService {
	private readonly logger = new Logger(VehicleChargesService.name);

	constructor(
		@InjectDatabase() private readonly db: Db,
		private readonly conversion: ConversionService,
	) {}

	async listByVehicle(vehicleId: string) {
		const rows = await this.db.vehicleCharge.findMany({
			where: { vehicleId },
			orderBy: { startDate: "desc" },
			select: {
				id: true,
				label: true,
				category: true,
				amount: true,
				currency: true,
				baseAmount: true,
				baseCurrency: true,
				fxRate: true,
				frequency: true,
				startDate: true,
				endDate: true,
				createdAt: true,
			},
		});

		const rates = await fcfaRates(
			this.db,
			rows.map((row) => row.currency),
		);

		return rows.map(
			({
				amount,
				baseAmount,
				baseCurrency,
				fxRate,
				startDate,
				endDate,
				createdAt,
				...row
			}) =>
				toFcfa(
					{
						...row,
						amountCents: toCents(amount),
						baseAmountCents: toCents(baseAmount),
						startDate: startDate.toISOString(),
						endDate: endDate?.toISOString() ?? null,
						createdAt: createdAt.toISOString(),
					},
					"currency",
					["amountCents"],
					fcfaFactor({ currency: row.currency, fxRate, baseCurrency }, rates),
				),
		);
	}

	async create(input: VehicleChargeCreateInput) {
		assertAllowed("vehicle.write");

		const currency = normalizeCurrency(input.currency ?? BUSINESS_CURRENCY);
		assertWholeAmounts(currency, input.amountCents);
		const fx = await this.conversion.convertFields(
			decimalFromCents(input.amountCents),
			currency,
		);

		await requireOwned(this.db, { vehicleId: input.vehicleId });

		const charge = await this.db.vehicleCharge.create({
			data: {
				vehicleId: input.vehicleId,
				label: input.label.trim(),
				amount: fromCents(input.amountCents) ?? 0,
				currency,
				...fx,
				frequency: input.frequency,
				category: input.category,
				startDate: parseDate(input.startDate) ?? new Date(),
				endDate: parseDate(input.endDate),
			},
			select: { id: true, vehicleId: true, label: true },
		});

		this.logger.log({
			message: "Vehicle charge recorded",
			chargeId: charge.id,
			vehicleId: charge.vehicleId,
		});

		return charge;
	}

	async delete(id: string): Promise<{ id: string }> {
		assertAllowed("vehicle.write");

		try {
			await this.db.vehicleCharge.delete({ where: { id } });
		} catch (error) {
			throw this.translate(error, id);
		}

		return { id };
	}

	private translate(error: unknown, id: string): unknown {
		if (
			error instanceof PrismaNamespace.PrismaClientKnownRequestError &&
			error.code === "P2025"
		) {
			return new NotFoundException(`Aucune charge avec l’identifiant ${id}.`);
		}
		return error;
	}
}
