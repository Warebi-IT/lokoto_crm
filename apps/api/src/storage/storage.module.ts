import { Module } from "@nestjs/common";
import { ContactsModule } from "../contacts/contacts.module";
import { IncidentsModule } from "../incidents/incidents.module";
import { InvoicesModule } from "../invoices/invoices.module";
import { RentalContractsModule } from "../rental-contracts/rental-contracts.module";
import { PrivateFilesController } from "./private-files.controller";

@Module({
	imports: [
		ContactsModule,
		IncidentsModule,
		InvoicesModule,
		RentalContractsModule,
	],
	controllers: [PrivateFilesController],
})
export class StorageModule {}
