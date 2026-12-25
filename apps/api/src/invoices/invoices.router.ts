import { Inject } from "@nestjs/common";
import {
	Ctx,
	Input,
	Mutation,
	Query,
	Router,
	UseMiddlewares,
} from "nestjs-trpc";
import type { z } from "zod";
import type { AuthedTrpcContext } from "../trpc/context.types";
import { AuthMiddleware } from "../trpc/middlewares/auth.middleware";
import {
	creditNoteInput,
	invoiceBalancesInput,
	invoiceContractInput,
	invoiceIdInput,
	invoiceListInput,
} from "./invoices.contracts";
import { InvoicesService } from "./invoices.service";

@Router({ alias: "invoices" })
@UseMiddlewares(AuthMiddleware)
export class InvoicesRouter {
	constructor(
		@Inject(InvoicesService) private readonly invoices: InvoicesService,
	) {}

	@Query({ input: invoiceListInput })
	async list(@Input() input: z.infer<typeof invoiceListInput>) {
		return this.invoices.list(input);
	}

	@Query({ input: invoiceIdInput })
	async byId(@Input("id") id: string) {
		return this.invoices.byId(id);
	}

	@Query({ input: invoiceContractInput })
	async forContract(@Input("rentalContractId") rentalContractId: string) {
		return this.invoices.forContract(rentalContractId);
	}

	@Query({ input: invoiceBalancesInput })
	async balances(@Input("rentalContractIds") rentalContractIds: string[]) {
		return this.invoices.balances(rentalContractIds);
	}

	@Mutation({ input: invoiceContractInput })
	async prepare(@Input("rentalContractId") rentalContractId: string) {
		return this.invoices.prepare(rentalContractId);
	}

	@Mutation({ input: invoiceIdInput })
	async issue(@Ctx() ctx: AuthedTrpcContext, @Input("id") id: string) {
		return this.invoices.issue(id, ctx.user.id);
	}

	@Mutation({ input: creditNoteInput })
	async creditNote(
		@Ctx() ctx: AuthedTrpcContext,
		@Input() input: z.infer<typeof creditNoteInput>,
	) {
		return this.invoices.creditNote(input, ctx.user.id);
	}

	@Mutation({ input: invoiceIdInput })
	async pdf(@Input("id") id: string) {
		return this.invoices.pdf(id);
	}

	@Mutation({ input: invoiceListInput })
	async exportCsv(@Input() input: z.infer<typeof invoiceListInput>) {
		return this.invoices.exportCsv(input);
	}
}
