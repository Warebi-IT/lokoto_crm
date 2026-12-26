import {
	CLIENT_IP_HEADER,
	CLIENT_IP_SIGNATURE_HEADER,
	verifiedClientIp,
} from "@crm/auth/client-ip";
import type { BaseTrpcContext } from "./context.types";

export function requestIp(ctx: BaseTrpcContext): string {
	const headers = ctx.req?.headers ?? {};

	return (
		verifiedClientIp(
			headers[CLIENT_IP_HEADER],
			headers[CLIENT_IP_SIGNATURE_HEADER],
			process.env.BETTER_AUTH_SECRET,
		) ??
		ctx.req?.socket?.remoteAddress ??
		"unknown"
	);
}
