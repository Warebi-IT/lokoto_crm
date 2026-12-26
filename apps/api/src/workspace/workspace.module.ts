import { Module } from "@nestjs/common";
import { AgentModule } from "../agent/agent.module";
import { TrpcModule } from "../trpc/trpc.module";
import { WorkspaceRouter } from "./workspace.router";
import { WorkspaceService } from "./workspace.service";
import { WorkspaceCreationService } from "./workspace-creation.service";
import { WorkspaceLogoController } from "./workspace-logo.controller";

@Module({
	imports: [AgentModule, TrpcModule],
	controllers: [WorkspaceLogoController],
	providers: [WorkspaceService, WorkspaceCreationService, WorkspaceRouter],
	exports: [WorkspaceService],
})
export class WorkspaceModule {}
