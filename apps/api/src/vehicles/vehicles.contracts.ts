import {
	FinancingType,
	FuelType,
	MarketCategory,
	VehicleStatus,
	VehicleType,
} from "@crm/db";
import { z } from "zod";
import { bulkIdsInput } from "../crm/bulk";
import {
	businessCurrency,
	optionalAmountCents,
} from "../currency/currency.contracts";
import { recordFieldValues } from "../fields/fields.contracts";
import { listInput } from "../trpc/list-input";

const vehicleTypeEnum = z.enum(
	Object.values(VehicleType) as [VehicleType, ...VehicleType[]],
);

const fuelTypeEnum = z.enum(
	Object.values(FuelType) as [FuelType, ...FuelType[]],
);

const vehicleStatusEnum = z.enum(
	Object.values(VehicleStatus) as [VehicleStatus, ...VehicleStatus[]],
);

const marketCategoryEnum = z.enum(
	Object.values(MarketCategory) as [MarketCategory, ...MarketCategory[]],
);

const financingTypeEnum = z.enum(
	Object.values(FinancingType) as [FinancingType, ...FinancingType[]],
);

export const vehicleListInput = listInput.extend({
	status: z.string().default("all"),
	type: z.string().default("all"),
});

export const vehicleCatalogInput = z.object({
	q: z.string().trim().default(""),
	make: z.string().trim().optional(),
});

export type VehicleListInput = z.infer<typeof vehicleListInput>;
export type VehicleCatalogInput = z.infer<typeof vehicleCatalogInput>;

export const vehicleCreateInput = z.object({
	type: vehicleTypeEnum,
	fuelType: fuelTypeEnum,
	seats: z.number().int().min(1, "A vehicle needs at least one seat.").max(100),
	vehicleCatalogId: z.string().trim().optional(),
	make: z.string().trim().min(1, "A vehicle needs a make."),
	model: z.string().trim().min(1, "A vehicle needs a model."),
	year: z.number().int().min(1950).max(2100).nullable().optional(),
	plateNumber: z.string().trim().min(1, "A vehicle needs a plate number."),
	vin: z.string().trim().nullable().optional(),
	color: z.string().trim().nullable().optional(),
	dailyRateCents: optionalAmountCents,
	currency: businessCurrency.optional(),
	mileage: z.number().int().min(0).optional(),
	insurancePolicyNumber: z.string().trim().nullable().optional(),
	insuranceExpiresAt: z.string().nullable().optional(),
	registrationExpiresAt: z.string().nullable().optional(),
	technicalInspectionExpiresAt: z.string().nullable().optional(),
	roadTaxExpiresAt: z.string().nullable().optional(),
	categoryId: z.string().nullable().optional(),
	nextMaintenanceAtKm: z.number().int().min(0).nullable().optional(),
	nextMaintenanceAtDate: z.string().nullable().optional(),
	marketCategory: marketCategoryEnum.nullable().optional(),
});

export type VehicleCreateInput = z.infer<typeof vehicleCreateInput>;

const vehicleUpdateInput = z.object({
	type: vehicleTypeEnum.optional(),
	fuelType: fuelTypeEnum.optional(),
	seats: z.number().int().min(1).max(100).nullable().optional(),
	make: z.string().trim().min(1).optional(),
	model: z.string().trim().min(1).optional(),
	year: z.number().int().min(1950).max(2100).nullable().optional(),
	plateNumber: z.string().trim().min(1).optional(),
	vin: z.string().nullable().optional(),
	color: z.string().nullable().optional(),
	status: vehicleStatusEnum.optional(),
	dailyRateCents: optionalAmountCents,
	currency: businessCurrency.optional(),
	mileage: z.number().int().min(0).optional(),
	insurancePolicyNumber: z.string().nullable().optional(),
	insuranceExpiresAt: z.string().nullable().optional(),
	registrationExpiresAt: z.string().nullable().optional(),
	technicalInspectionExpiresAt: z.string().nullable().optional(),
	roadTaxExpiresAt: z.string().nullable().optional(),
	categoryId: z.string().nullable().optional(),
	nextMaintenanceAtKm: z.number().int().min(0).nullable().optional(),
	nextMaintenanceAtDate: z.string().nullable().optional(),
	marketCategory: marketCategoryEnum.nullable().optional(),
	marketplacePublished: z.boolean().optional(),
	fields: recordFieldValues.optional(),
});

export type VehicleUpdateInput = z.infer<typeof vehicleUpdateInput>;

export const vehicleUpdateArgs = z.object({
	id: z.string(),
	data: vehicleUpdateInput,
});

export const vehicleIdInput = z.object({ id: z.string() });

export const vehicleAvailabilityInput = z.object({
	startDate: z.string().min(1, "Choose a start date."),
	endDate: z.string().min(1, "Choose an end date."),
});

export type VehicleAvailabilityInput = z.infer<typeof vehicleAvailabilityInput>;

export const vehicleBulkInput = bulkIdsInput;

export const vehicleBulkStatusInput = bulkIdsInput.extend({
	status: vehicleStatusEnum,
});

export type VehicleBulkStatusInput = z.infer<typeof vehicleBulkStatusInput>;

export const vehicleSetFinancingInput = z
	.object({
		vehicleId: z.string(),
		type: financingTypeEnum,
		principalAmountCents: optionalAmountCents,
		monthlyPaymentCents: optionalAmountCents,
		currency: businessCurrency.optional(),
		interestRate: z.number().min(0).max(100).nullable().optional(),
		fiscalDepreciationRate: z
			.number()
			.positive()
			.max(100)
			.nullable()
			.optional(),
		termMonths: z.number().int().min(1).max(600).nullable().optional(),
		startDate: z.string().min(1, "Financing needs a start date."),
	})
	.superRefine((input, context) => {
		if (input.type === FinancingType.PURCHASE) {
			if (
				input.principalAmountCents === null ||
				input.principalAmountCents === undefined
			) {
				context.addIssue({
					code: "custom",
					path: ["principalAmountCents"],
					message: "Un achat comptant nécessite un prix d’achat.",
				});
			}
			if (!input.termMonths) {
				context.addIssue({
					code: "custom",
					path: ["termMonths"],
					message: "Un achat comptant nécessite une durée d’amortissement.",
				});
			}
			return;
		}
		if (input.type === FinancingType.LEASING && input.fiscalDepreciationRate) {
			context.addIssue({
				code: "custom",
				path: ["fiscalDepreciationRate"],
				message: "Le leasing ne peut pas être amorti fiscalement.",
			});
		}
		if (
			input.monthlyPaymentCents === null ||
			input.monthlyPaymentCents === undefined
		) {
			context.addIssue({
				code: "custom",
				path: ["monthlyPaymentCents"],
				message: "Ce financement nécessite une mensualité.",
			});
		}
		if (
			input.type === FinancingType.LOAN &&
			(input.principalAmountCents === null ||
				input.principalAmountCents === undefined)
		) {
			context.addIssue({
				code: "custom",
				path: ["principalAmountCents"],
				message: "Un crédit nécessite un capital financé.",
			});
		}
	});

export type VehicleSetFinancingInput = z.infer<typeof vehicleSetFinancingInput>;

export const vehicleClearFinancingInput = z.object({ vehicleId: z.string() });
