import { Module } from "@nestjs/common";
import { TrpcModule } from "../trpc/trpc.module";
import { InvitationService } from "./invitation.service";
import { TeamRouter } from "./team.router";
import { TeamService } from "./team.service";

@Module({
	imports: [TrpcModule],
	providers: [TeamService, InvitationService, TeamRouter],
	exports: [TeamService, InvitationService],
})
export class TeamModule {}
