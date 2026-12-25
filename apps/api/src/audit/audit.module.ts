import { Module } from "@nestjs/common";
import { AuditRouter } from "./audit.router";
import { AuditService } from "./audit.service";

@Module({
	providers: [AuditRouter, AuditService],
})
export class AuditModule {}
