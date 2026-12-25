const OPTIMIZED_HOSTS = [
	/\.blob\.vercel-storage\.com$/,
	/\.s3\.[^.]+\.cloud\.ovh\.net$/,
];

export function isOptimizedImage(src: string): boolean {
	if (src.startsWith("/")) return true;
	try {
		const url = new URL(src);
		return (
			url.protocol === "https:" &&
			OPTIMIZED_HOSTS.some((host) => host.test(url.hostname))
		);
	} catch {
		return false;
	}
}
