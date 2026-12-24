import {
	CLIENT_IP_HEADER,
	CLIENT_IP_SIGNATURE_HEADER,
	verifiedClientIp,
} from "@crm/auth/client-ip";
import { Inject } from "@nestjs/common";
import { Ctx, Input, Mutation, Query, Router } from "nestjs-trpc";
import type { z } from "zod";
import type { BaseTrpcContext } from "../trpc/context.types";
import {
	publicCatalogueInput,
	publicRequestInput,
	publicVehicleInput,
} from "./public-booking.contracts";
import {
	PublicCatalogueService,
	resolveStay,
} from "./public-catalogue.service";

@Router({ alias: "publicBooking" })
export class PublicBookingRouter {
	constructor(
		@Inject(PublicCatalogueService)
		private readonly catalogue: PublicCatalogueService,
	) {}

	@Query({ input: publicCatalogueInput })
	async agency(@Input() input: z.infer<typeof publicCatalogueInput>) {
		const agency = await this.catalogue.agencyBySlug(input.slug);
		const vehicles = await this.catalogue.vehicles(
			{ agencyIds: [agency.id], marketplace: false },
			resolveStay(input.from, input.to),
		);

		return { agency: agency.shown, vehicles };
	}

	@Query({ input: publicVehicleInput })
	async vehicle(@Input() input: z.infer<typeof publicVehicleInput>) {
		const agency = await this.catalogue.agencyBySlug(input.slug);
		const detail = await this.catalogue.vehicle(
			{ agencyIds: [agency.id], marketplace: false },
			input.vehicleId,
			resolveStay(input.from, input.to),
		);

		return { agency: agency.shown, ...detail };
	}

	@Mutation({ input: publicRequestInput })
	async request(
		@Ctx() ctx: BaseTrpcContext,
		@Input() input: z.infer<typeof publicRequestInput>,
	) {
		const agency = await this.catalogue.agencyBySlug(input.slug);
		const headers = ctx.req?.headers ?? {};
		const address =
			verifiedClientIp(
				headers[CLIENT_IP_HEADER],
				headers[CLIENT_IP_SIGNATURE_HEADER],
				process.env.BETTER_AUTH_SECRET,
			) ??
			ctx.req?.socket?.remoteAddress ??
			"unknown";

		return this.catalogue.request(
			{ agencyIds: [agency.id], marketplace: false },
			agency.id,
			input,
			address,
		);
	}
}
