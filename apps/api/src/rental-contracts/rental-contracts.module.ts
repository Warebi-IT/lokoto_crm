import { Module } from "@nestjs/common";
import { CurrencyModule } from "../currency/currency.module";
import { FieldsModule } from "../fields/fields.module";
import { TrpcModule } from "../trpc/trpc.module";
import { ContractDocumentService } from "./contract-document.service";
import { RentalContractsRouter } from "./rental-contracts.router";
import { RentalContractsService } from "./rental-contracts.service";
import { RentalLateController } from "./rental-late.controller";
import { RentalLateService } from "./rental-late.service";

@Module({
	imports: [FieldsModule, TrpcModule, CurrencyModule],
	controllers: [RentalLateController],
	providers: [
		RentalContractsService,
		RentalContractsRouter,
		RentalLateService,
		ContractDocumentService,
	],
	exports: [RentalContractsService, ContractDocumentService],
})
export class RentalContractsModule {}
