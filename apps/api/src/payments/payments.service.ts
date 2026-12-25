import {
	type Db,
	PaymentMethod,
	PaymentStatus,
	Prisma as PrismaNamespace,
} from "@crm/db";
import { normalizeCurrency } from "@crm/db/currency";
import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { BusinessRuleError } from "../crm/business-rule";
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
import { assertNotInvoiced, syncPaidStatus } from "../invoices/ledger";
import { assertAllowed } from "../permissions/actor";
import type {
	PaymentCreateInput,
	PaymentUpdateInput,
} from "./payments.contracts";

const RECORDED_BY_SELECT = {
	id: true,
	name: true,
	email: true,
	image: true,
} as const;

const REFERENCED_METHODS: readonly PaymentMethod[] = [
	PaymentMethod.WAVE,
	PaymentMethod.ORANGE_MONEY,
];

function assertReferenced(
	method: PaymentMethod,
	reference: string | null | undefined,
): void {
	if (REFERENCED_METHODS.includes(method) && !reference?.trim()) {
		throw new BusinessRuleError(
			"REFERENCE_MANQUANTE",
			"Indiquez la référence de la transaction pour Wave ou Orange Money.",
		);
	}
}

@Injectable()
export class PaymentsService {
	private readonly logger = new Logger(PaymentsService.name);

	constructor(
		@InjectDatabase() private readonly db: Db,
		private readonly conversion: ConversionService,
	) {}

	async listByContract(rentalContractId: string) {
		const rows = await this.db.payment.findMany({
			where: { rentalContractId },
			orderBy: { createdAt: "desc" },
			select: {
				id: true,
				type: true,
				amount: true,
				currency: true,
				baseAmount: true,
				baseCurrency: true,
				fxRate: true,
				method: true,
				status: true,
				reference: true,
				paidAt: true,
				notes: true,
				recordedBy: { select: RECORDED_BY_SELECT },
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
				paidAt,
				createdAt,
				...row
			}) =>
				toFcfa(
					{
						...row,
						amountCents: toCents(amount),
						baseAmountCents: toCents(baseAmount),
						paidAt: paidAt?.toISOString() ?? null,
						createdAt: createdAt.toISOString(),
					},
					"currency",
					["amountCents"],
					fcfaFactor({ currency: row.currency, fxRate, baseCurrency }, rates),
				),
		);
	}

	async create(input: PaymentCreateInput, recordedById: string) {
		const currency = normalizeCurrency(input.currency ?? BUSINESS_CURRENCY);
		assertWholeAmounts(currency, input.amountCents);
		assertReferenced(input.method, input.reference);
		await requireOwned(this.db, {
			rentalContractId: input.rentalContractId,
		});
		const fx = await this.conversion.convertFields(
			decimalFromCents(input.amountCents),
			currency,
		);

		try {
			const payment = await this.db.payment.create({
				data: {
					rentalContractId: input.rentalContractId,
					type: input.type,
					amount: fromCents(input.amountCents) ?? 0,
					currency,
					...fx,
					method: input.method,
					status: input.status ?? PaymentStatus.COMPLETED,
					reference: input.reference ?? null,
					paidAt: parseDate(input.paidAt) ?? new Date(),
					notes: input.notes ?? null,
					recordedById,
				},
				select: { id: true, rentalContractId: true, type: true },
			});

			await syncPaidStatus(this.db, payment.rentalContractId);

			this.logger.log({
				message: "Payment recorded",
				paymentId: payment.id,
				rentalContractId: payment.rentalContractId,
				type: payment.type,
			});

			return payment;
		} catch (error) {
			throw this.translate(error, input.rentalContractId);
		}
	}

	async update(id: string, input: PaymentUpdateInput) {
		const current = await this.find(id);

		if (input.status !== undefined && input.status !== current.status) {
			if (current.status !== PaymentStatus.PENDING) {
				assertAllowed("payment.amend");
			}
			if (current.status === PaymentStatus.COMPLETED) {
				await assertNotInvoiced(this.db, current.rentalContractId);
			}
		}
		if (input.reference !== undefined) {
			assertReferenced(current.method, input.reference);
		}

		try {
			await this.db.payment.update({
				where: { id },
				data: {
					status: input.status,
					reference: input.reference,
					paidAt:
						input.paidAt === undefined ? undefined : parseDate(input.paidAt),
					notes: input.notes,
				},
				select: { id: true },
			});
		} catch (error) {
			throw this.translate(error, id);
		}

		await syncPaidStatus(this.db, current.rentalContractId);

		return { id };
	}

	async delete(id: string): Promise<{ id: string }> {
		assertAllowed("payment.amend");

		const current = await this.find(id);
		await assertNotInvoiced(this.db, current.rentalContractId);

		try {
			await this.db.payment.delete({ where: { id } });
		} catch (error) {
			throw this.translate(error, id);
		}

		return { id };
	}

	private async find(id: string) {
		const payment = await this.db.payment.findUnique({
			where: { id },
			select: { status: true, method: true, rentalContractId: true },
		});

		if (!payment) {
			throw new NotFoundException(`Aucun paiement avec l’identifiant ${id}.`);
		}

		return payment;
	}

	private translate(error: unknown, id: string): unknown {
		if (
			error instanceof PrismaNamespace.PrismaClientKnownRequestError &&
			error.code === "P2025"
		) {
			return new NotFoundException(`Aucun paiement avec l’identifiant ${id}.`);
		}
		return error;
	}
}
