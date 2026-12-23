import { Module } from "@nestjs/common";
import { CurrencyModule } from "../currency/currency.module";
import { TrpcModule } from "../trpc/trpc.module";
import { VehicleCategoriesRouter } from "./vehicle-categories.router";
import { VehicleCategoriesService } from "./vehicle-categories.service";

@Module({
	imports: [TrpcModule, CurrencyModule],
	providers: [VehicleCategoriesService, VehicleCategoriesRouter],
})
export class VehicleCategoriesModule {}
