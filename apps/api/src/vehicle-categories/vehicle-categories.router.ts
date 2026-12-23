import { Inject } from "@nestjs/common";
import { Input, Mutation, Query, Router, UseMiddlewares } from "nestjs-trpc";
import type { z } from "zod";
import { AuthMiddleware } from "../trpc/middlewares/auth.middleware";
import {
	vehicleCategoryCreateInput,
	vehicleCategoryUpdateArgs,
} from "./vehicle-categories.contracts";
import { VehicleCategoriesService } from "./vehicle-categories.service";

@Router({ alias: "vehicleCategories" })
@UseMiddlewares(AuthMiddleware)
export class VehicleCategoriesRouter {
	constructor(
		@Inject(VehicleCategoriesService)
		private readonly categories: VehicleCategoriesService,
	) {}

	@Query()
	async list() {
		return this.categories.list();
	}

	@Mutation({ input: vehicleCategoryCreateInput })
	async create(@Input() input: z.infer<typeof vehicleCategoryCreateInput>) {
		return this.categories.create(input);
	}

	@Mutation({ input: vehicleCategoryUpdateArgs })
	async update(@Input() input: z.infer<typeof vehicleCategoryUpdateArgs>) {
		return this.categories.update(input.id, input.data);
	}
}
