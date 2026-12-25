import { AsyncLocalStorage } from "node:async_hooks";
import { can, type Permission } from "@crm/auth/permissions";
import { ForbiddenException } from "@nestjs/common";

interface Actor {
	role: string | null;
	userId?: string | null;
	name?: string | null;
}

export const FORBIDDEN_MESSAGE = "Cette action est réservée au gérant.";

const storage = new AsyncLocalStorage<Actor>();

let fallbackRole: string | null = null;

export function setFallbackRole(role: string | null): void {
	fallbackRole = role;
}

export function runAsRole<T>(
	role: string | null,
	fn: () => T | PromiseLike<T>,
	identity?: { userId: string; name: string | null },
): Promise<T> {
	return storage.run({ role, ...identity }, async () => await fn());
}

export function currentActor(): { userId: string | null; name: string | null } {
	const actor = storage.getStore();

	return { userId: actor?.userId ?? null, name: actor?.name ?? null };
}

export function currentRole(): string | null {
	const actor = storage.getStore();

	return actor ? actor.role : fallbackRole;
}

export function allowed(permission: Permission): boolean {
	return can(currentRole(), permission);
}

export function assertAllowed(
	permission: Permission,
	message: string = FORBIDDEN_MESSAGE,
): void {
	if (!allowed(permission)) throw new ForbiddenException(message);
}
