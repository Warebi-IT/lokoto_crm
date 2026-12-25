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
	contactBulkInput,
	contactCreateInput,
	contactIdInput,
	contactListInput,
	contactOptionsInput,
	contactPhoneInput,
	contactSituationsInput,
	contactSuspendInput,
	contactUpdateArgs,
	contactVerifyInput,
	factDecisionInput,
} from "./contacts.contracts";
import { ContactsService } from "./contacts.service";

@Router({ alias: "contacts" })
@UseMiddlewares(AuthMiddleware)
export class ContactsRouter {
	constructor(
		@Inject(ContactsService) private readonly contacts: ContactsService,
	) {}

	@Query({ input: contactListInput })
	async list(@Input() input: z.infer<typeof contactListInput>) {
		return this.contacts.list(input);
	}

	@Query({ input: contactSituationsInput })
	async situations(@Input("contactIds") contactIds: string[]) {
		return this.contacts.situations(contactIds);
	}

	@Query({ input: contactIdInput })
	async byId(@Input("id") id: string) {
		return this.contacts.byId(id);
	}

	@Query({ input: contactOptionsInput })
	async options(@Input("q") q: string) {
		return this.contacts.options(q);
	}

	@Query({ input: contactPhoneInput })
	async byPhone(@Input("phone") phone: string) {
		return this.contacts.byPhone(phone);
	}

	@Mutation({ input: contactVerifyInput })
	async verify(@Input() input: z.infer<typeof contactVerifyInput>) {
		return this.contacts.verify(input);
	}

	@Mutation({ input: contactSuspendInput })
	async suspend(@Input() input: z.infer<typeof contactSuspendInput>) {
		return this.contacts.suspend(input);
	}

	@Mutation({ input: contactIdInput })
	async liftSuspension(@Input("id") id: string) {
		return this.contacts.liftSuspension(id);
	}

	@Mutation({ input: contactIdInput })
	async revealIdentity(@Input("id") id: string) {
		return this.contacts.revealIdentity(id);
	}

	@Mutation({ input: contactIdInput })
	async anonymize(@Input("id") id: string) {
		return this.contacts.anonymize(id);
	}

	@Mutation({ input: contactCreateInput })
	async create(@Input() input: z.infer<typeof contactCreateInput>) {
		return this.contacts.create(input);
	}

	@Mutation({ input: contactUpdateArgs })
	async update(@Input() input: z.infer<typeof contactUpdateArgs>) {
		return this.contacts.update(input.id, input.data);
	}

	@Mutation({ input: contactIdInput })
	async delete(@Input("id") id: string) {
		return this.contacts.delete(id);
	}

	@Mutation({ input: contactIdInput })
	async enrich(@Input("id") id: string) {
		return this.contacts.enrich(id);
	}

	@Mutation({ input: contactBulkInput })
	async bulkEnrich(@Input("ids") ids: string[]) {
		return this.contacts.bulkEnrich(ids);
	}

	@Mutation({ input: contactBulkInput })
	async bulkDelete(@Input("ids") ids: string[]) {
		return this.contacts.bulkDelete(ids);
	}

	@Mutation({ input: factDecisionInput })
	async decideFact(
		@Ctx() ctx: AuthedTrpcContext,
		@Input() input: z.infer<typeof factDecisionInput>,
	) {
		return this.contacts.decideFact(input, ctx.user.id);
	}
}
