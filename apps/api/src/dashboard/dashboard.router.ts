import { Inject } from "@nestjs/common";
import { Ctx, Input, Query, Router, UseMiddlewares } from "nestjs-trpc";
import type { z } from "zod";
import type { AuthedTrpcContext } from "../trpc/context.types";
import { AuthMiddleware } from "../trpc/middlewares/auth.middleware";
import { dashboardSummaryInput } from "./dashboard.contracts";
import { DashboardService } from "./dashboard.service";
import { KpiService } from "./kpi.service";
import { periodInput } from "./period";

@Router({ alias: "dashboard" })
@UseMiddlewares(AuthMiddleware)
export class DashboardRouter {
	constructor(
		@Inject(DashboardService) private readonly dashboard: DashboardService,
		@Inject(KpiService) private readonly indicators: KpiService,
	) {}

	@Query({ input: periodInput })
	async kpis(@Input() input: z.infer<typeof periodInput>) {
		return this.indicators.kpis(input);
	}

	@Query({ input: dashboardSummaryInput })
	async summary(
		@Ctx() ctx: AuthedTrpcContext,
		@Input() input: z.infer<typeof dashboardSummaryInput>,
	) {
		return this.dashboard.summary(ctx.user.id, input);
	}
}
