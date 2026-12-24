import { Module } from "@nestjs/common";
import { CurrencyModule } from "../currency/currency.module";
import { TrpcModule } from "../trpc/trpc.module";
import { DashboardRouter } from "./dashboard.router";
import { DashboardService } from "./dashboard.service";
import { KpiService } from "./kpi.service";

@Module({
	imports: [TrpcModule, CurrencyModule],
	providers: [DashboardService, KpiService, DashboardRouter],
})
export class DashboardModule {}
