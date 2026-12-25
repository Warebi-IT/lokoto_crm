import { Module } from "@nestjs/common";
import { AgentModule } from "../agent/agent.module";
import { FieldsModule } from "../fields/fields.module";
import { TrpcModule } from "../trpc/trpc.module";
import { ContactDocumentFileController } from "./contact-document-file.controller";
import { ContactDocumentsController } from "./contact-documents.controller";
import { ContactsRouter } from "./contacts.router";
import { ContactsService } from "./contacts.service";

@Module({
	imports: [FieldsModule, TrpcModule, AgentModule],
	controllers: [ContactDocumentsController, ContactDocumentFileController],
	providers: [ContactsService, ContactsRouter],
	exports: [ContactsService],
})
export class ContactsModule {}
