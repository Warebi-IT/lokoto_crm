import { signUpOpen } from "@crm/auth";
import { Suspense } from "react";
import { SettingsSidebar, SettingsSidebarFallback } from "./settings-sidebar";

export default function SettingsLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	const showSso = !signUpOpen();

	return (
		<div className="flex min-h-0 min-w-0 flex-1 flex-col md:flex-row">
			<Suspense fallback={<SettingsSidebarFallback showSso={showSso} />}>
				<SettingsSidebar showSso={showSso} />
			</Suspense>
			{children}
		</div>
	);
}
