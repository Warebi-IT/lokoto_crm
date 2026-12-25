import { AsyncLocalStorage } from "node:async_hooks";
import { Prisma } from "./generated/prisma/client";

export const SOFT_DELETE_MODELS: ReadonlySet<string> = new Set([
	"Contact",
	"Vehicle",
	"RentalContract",
]);

const including = new AsyncLocalStorage<boolean>();

export function withDeleted<T>(fn: () => T | PromiseLike<T>): Promise<T> {
	return including.run(true, async () => await fn());
}

const HIDDEN_FROM = new Set([
	"findFirst",
	"findFirstOrThrow",
	"findMany",
	"findUnique",
	"findUniqueOrThrow",
	"count",
	"aggregate",
	"groupBy",
	"update",
	"updateMany",
	"updateManyAndReturn",
]);

type Row = Record<string, unknown>;

export const softDelete = Prisma.defineExtension({
	name: "softDelete",
	query: {
		$allModels: {
			async $allOperations({ model, operation, args, query }) {
				if (
					!SOFT_DELETE_MODELS.has(model) ||
					!HIDDEN_FROM.has(operation) ||
					including.getStore()
				) {
					return query(args);
				}

				const where = (args as Row).where as Row | undefined;

				if (where && "deletedAt" in where) {
					return query(args);
				}

				return query({
					...(args as Row),
					where: { ...where, deletedAt: null },
				});
			},
		},
	},
});
