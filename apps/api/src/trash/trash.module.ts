import { Module } from "@nestjs/common";
import { TrashRouter } from "./trash.router";
import { TrashService } from "./trash.service";

@Module({
	providers: [TrashRouter, TrashService],
})
export class TrashModule {}
