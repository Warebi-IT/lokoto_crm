import { Inject } from "@nestjs/common";
import { Input, Mutation, Query, Router, UseMiddlewares } from "nestjs-trpc";
import type { z } from "zod";
import { AuthMiddleware } from "../trpc/middlewares/auth.middleware";
import {
	vehicleAvailabilityInput,
	vehicleBulkInput,
	vehicleBulkStatusInput,
	vehicleCatalogInput,
	vehicleClearFinancingInput,
	vehicleCreateInput,
	vehicleIdInput,
	vehicleListInput,
	vehicleSetFinancingInput,
	vehicleUpdateArgs,
} from "./vehicles.contracts";
import { VehiclesService } from "./vehicles.service";

@Router({ alias: "vehicles" })
@UseMiddlewares(AuthMiddleware)
export class VehiclesRouter {
	constructor(
		@Inject(VehiclesService) private readonly vehicles: VehiclesService,
	) {}

	@Query({ input: vehicleListInput })
	async list(@Input() input: z.infer<typeof vehicleListInput>) {
		return this.vehicles.list(input);
	}

	@Query({ input: vehicleIdInput })
	async byId(@Input("id") id: string) {
		return this.vehicles.byId(id);
	}

	@Query({ input: vehicleAvailabilityInput })
	async availability(@Input() input: z.infer<typeof vehicleAvailabilityInput>) {
		return this.vehicles.availability(input);
	}

	@Query()
	async presence() {
		return this.vehicles.presence();
	}

	@Query()
	async expiring() {
		return this.vehicles.expiring();
	}

	@Query({ input: vehicleCatalogInput })
	async catalog(@Input() input: z.infer<typeof vehicleCatalogInput>) {
		return this.vehicles.catalog(input);
	}

	@Query()
	async makes() {
		return this.vehicles.makes();
	}

	@Mutation({ input: vehicleCreateInput })
	async create(@Input() input: z.infer<typeof vehicleCreateInput>) {
		return this.vehicles.create(input);
	}

	@Mutation({ input: vehicleUpdateArgs })
	async update(@Input() input: z.infer<typeof vehicleUpdateArgs>) {
		return this.vehicles.update(input.id, input.data);
	}

	@Mutation({ input: vehicleIdInput })
	async delete(@Input("id") id: string) {
		return this.vehicles.delete(id);
	}

	@Mutation({ input: vehicleBulkStatusInput })
	async bulkSetStatus(@Input() input: z.infer<typeof vehicleBulkStatusInput>) {
		return this.vehicles.bulkSetStatus(input);
	}

	@Mutation({ input: vehicleBulkInput })
	async bulkDelete(@Input("ids") ids: string[]) {
		return this.vehicles.bulkDelete(ids);
	}

	@Mutation({ input: vehicleSetFinancingInput })
	async setFinancing(@Input() input: z.infer<typeof vehicleSetFinancingInput>) {
		return this.vehicles.setFinancing(input);
	}

	@Mutation({ input: vehicleClearFinancingInput })
	async clearFinancing(@Input("vehicleId") vehicleId: string) {
		return this.vehicles.clearFinancing(vehicleId);
	}
}
