export async function uploadErrorMessage(
	response: Response,
): Promise<string | null> {
	if (response.status !== 400) return null;

	const body = (await response.json().catch(() => null)) as {
		message?: unknown;
	} | null;

	return typeof body?.message === "string" ? body.message : null;
}
