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
import type {
	AuthedTrpcContext,
	BaseTrpcContext,
	UserTrpcContext,
} from "../trpc/context.types";
import {
	AuthMiddleware,
	UserMiddleware,
} from "../trpc/middlewares/auth.middleware";
import { InvitationService } from "./invitation.service";
import {
	invitationIdInput,
	inviteMemberInput,
	removeMemberInput,
} from "./team.contracts";
import { TeamService } from "./team.service";

@Router({ alias: "team" })
export class TeamRouter {
	constructor(
		@Inject(TeamService) private readonly team: TeamService,
		@Inject(InvitationService) private readonly invites: InvitationService,
	) {}

	@Mutation({ input: inviteMemberInput })
	@UseMiddlewares(AuthMiddleware)
	async invite(
		@Ctx() ctx: AuthedTrpcContext,
		@Input() input: z.infer<typeof inviteMemberInput>,
	) {
		return this.team.invite(ctx.user.id, input);
	}

	@Query()
	@UseMiddlewares(AuthMiddleware)
	async invitations() {
		return this.team.invitations();
	}

	@Mutation({ input: invitationIdInput })
	@UseMiddlewares(AuthMiddleware)
	async resend(
		@Ctx() ctx: AuthedTrpcContext,
		@Input() input: z.infer<typeof invitationIdInput>,
	) {
		return this.team.resend(ctx.user.id, input.id);
	}

	@Mutation({ input: invitationIdInput })
	@UseMiddlewares(AuthMiddleware)
	async cancel(@Input() input: z.infer<typeof invitationIdInput>) {
		return this.team.cancel(input.id);
	}

	@Mutation({ input: removeMemberInput })
	@UseMiddlewares(AuthMiddleware)
	async remove(
		@Ctx() ctx: AuthedTrpcContext,
		@Input() input: z.infer<typeof removeMemberInput>,
	) {
		return this.team.remove(ctx.user.id, input.memberId);
	}

	@Query({ input: invitationIdInput })
	async invitation(
		@Ctx() ctx: BaseTrpcContext,
		@Input() input: z.infer<typeof invitationIdInput>,
	) {
		return this.invites.view(input.id, ctx.session?.user ?? null);
	}

	@Query()
	@UseMiddlewares(UserMiddleware)
	async myInvitations(@Ctx() ctx: UserTrpcContext) {
		return this.invites.mine(ctx.user);
	}

	@Mutation({ input: invitationIdInput })
	@UseMiddlewares(UserMiddleware)
	async accept(
		@Ctx() ctx: UserTrpcContext,
		@Input() input: z.infer<typeof invitationIdInput>,
	) {
		return this.invites.accept(ctx.user, input.id);
	}
}
