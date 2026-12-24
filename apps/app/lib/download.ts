function save(fileName: string, blob: Blob): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = fileName;
	link.click();
	URL.revokeObjectURL(url);
}

export function downloadBase64(
	fileName: string,
	base64: string,
	type = "application/pdf",
): void {
	const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

	save(fileName, new Blob([bytes], { type }));
}

export function downloadText(
	fileName: string,
	content: string,
	type = "text/csv;charset=utf-8",
): void {
	save(fileName, new Blob([content], { type }));
}
