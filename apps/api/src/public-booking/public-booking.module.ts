import { Module } from "@nestjs/common";
import { CurrencyModule } from "../currency/currency.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { TrpcModule } from "../trpc/trpc.module";
import { PublicBookingRouter } from "./public-booking.router";
import { PublicCatalogueService } from "./public-catalogue.service";

@Module({
	imports: [TrpcModule, CurrencyModule, NotificationsModule],
	providers: [PublicCatalogueService, PublicBookingRouter],
})
export class PublicBookingModule {}
