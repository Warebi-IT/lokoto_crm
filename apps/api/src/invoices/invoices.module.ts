import { Module } from "@nestjs/common";
import { TrpcModule } from "../trpc/trpc.module";
import { InvoicesRouter } from "./invoices.router";
import { InvoicesService } from "./invoices.service";

@Module({
	imports: [TrpcModule],
	providers: [InvoicesService, InvoicesRouter],
	exports: [InvoicesService],
})
export class InvoicesModule {}
