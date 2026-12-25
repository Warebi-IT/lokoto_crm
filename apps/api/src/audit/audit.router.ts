import { Inject } from "@nestjs/common";
import { Input, Query, Router, UseMiddlewares } from "nestjs-trpc";
import type { z } from "zod";
import { AuthMiddleware } from "../trpc/middlewares/auth.middleware";
import { auditListInput } from "./audit.contracts";
import { AuditService } from "./audit.service";

@Router({ alias: "audit" })
@UseMiddlewares(AuthMiddleware)
export class AuditRouter {
	constructor(@Inject(AuditService) private readonly audit: AuditService) {}

	@Query({ input: auditListInput })
	async list(@Input() input: z.infer<typeof auditListInput>) {
		return await this.audit.list(input);
	}
}
