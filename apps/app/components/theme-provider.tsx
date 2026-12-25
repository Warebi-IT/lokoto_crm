"use client";

import { usePathname } from "next/navigation";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import type * as React from "react";

const LIGHT_ONLY = ["/sign-in", "/join", "/onboarding", "/grant-access", "/a/"];

function isLightOnly(pathname: string | null): boolean {
	if (!pathname) return false;
	return LIGHT_ONLY.some(
		(prefix) =>
			pathname === prefix.replace(/\/$/, "") || pathname.startsWith(prefix),
	);
}

export function ThemeProvider({
	children,
	...props
}: React.ComponentProps<typeof NextThemesProvider>) {
	const pathname = usePathname();

	return (
		<NextThemesProvider
			attribute="class"
			defaultTheme="light"
			enableSystem
			disableTransitionOnChange
			forcedTheme={isLightOnly(pathname) ? "light" : undefined}
			{...props}
		>
			{children}
		</NextThemesProvider>
	);
}
