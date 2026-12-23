export function rejectionOf(promise: PromiseLike<unknown>): Promise<Error> {
	return Promise.resolve(promise).then(
		() => {
			throw new Error("Expected the call to be refused, but it succeeded.");
		},
		(error: Error) => error,
	);
}
