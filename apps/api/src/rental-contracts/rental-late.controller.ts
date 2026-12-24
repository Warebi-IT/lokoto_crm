import {
	Controller,
	ForbiddenException,
	Get,
	Headers,
	Post,
	ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import type { EnvironmentVariables } from "../config/env.validation";
import { RentalLateService } from "./rental-late.service";

@Controller("internal/sync")
export class RentalLateController {
	private readonly secret: string | undefined;

	constructor(
		private readonly late: RentalLateService,
		config: ConfigService<EnvironmentVariables, true>,
	) {
		this.secret = config.get("CRON_SECRET", { infer: true });
	}

	@Get("rentals")
	@AllowAnonymous()
	async viaGet(@Headers("authorization") authorization?: string) {
		return this.run(authorization);
	}

	@Post("rentals")
	@AllowAnonymous()
	async viaPost(@Headers("authorization") authorization?: string) {
		return this.run(authorization);
	}

	private async run(authorization?: string) {
		if (!this.secret) {
			throw new ServiceUnavailableException("Sync is not configured.");
		}

		if (authorization !== `Bearer ${this.secret}`) {
			throw new ForbiddenException();
		}

		return this.late.markLate();
	}
}
