import { Inject } from "@nestjs/common";
import { Input, Mutation, Query, Router, UseMiddlewares } from "nestjs-trpc";
import type { z } from "zod";
import { AuthMiddleware } from "../trpc/middlewares/auth.middleware";
import { trashListInput, trashRestoreInput } from "./trash.contracts";
import { TrashService } from "./trash.service";

@Router({ alias: "trash" })
@UseMiddlewares(AuthMiddleware)
export class TrashRouter {
	constructor(@Inject(TrashService) private readonly trash: TrashService) {}

	@Query({ input: trashListInput })
	async list(@Input() input: z.infer<typeof trashListInput>) {
		return await this.trash.list(input);
	}

	@Mutation({ input: trashRestoreInput })
	async restore(@Input() input: z.infer<typeof trashRestoreInput>) {
		return await this.trash.restore(input);
	}
}
