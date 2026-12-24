import { Logger } from "@nestjs/common";
import { createApp } from "./create-app";
import { RentalLateService } from "./rental-contracts/rental-late.service";

const LATE_CHECK_MS = 5 * 60 * 1000;

async function bootstrap() {
	const app = await createApp();
	app.enableShutdownHooks();

	const port = process.env.PORT ?? 3001;
	await app.listen(port);

	const late = app.get(RentalLateService);
	const markLate = () =>
		late.markLate().catch((error: unknown) => {
			new Logger("RentalLate").error(
				{ message: "Could not mark late rentals" },
				error instanceof Error ? error.stack : String(error),
			);
		});
	void markLate();
	setInterval(markLate, LATE_CHECK_MS).unref();

	new Logger("Bootstrap").log({
		message: `API listening on http://localhost:${port}`,
		port: Number(port),
		environment: process.env.NODE_ENV ?? "development",
	});
}

void bootstrap().catch((error: unknown) => {
	new Logger("Bootstrap").fatal(
		{ message: "API failed to start" },
		error instanceof Error ? error.stack : String(error),
	);
	process.exit(1);
});
