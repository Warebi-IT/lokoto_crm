import { VehicleIllustration } from "@crm/ui/components/vehicle-illustration";
import { cn } from "@crm/ui/lib/utils";
import type { ReactNode } from "react";

const SCENERY =
	'<rect width="960" height="520" fill="#cdeed4"/><circle cx="760" cy="176" r="64" fill="#fff6d6"/><path d="M0 344C160 300 300 312 440 332C600 356 760 296 960 324V520H0Z" fill="#9fe0ad"/><g transform="translate(188 384)"><path d="M-14 0C-10 -40 -16 -60 -34 -84L-26 -88C-14 -72 -8 -68 -6 -60C-4 -80 -8 -100 -16 -116L-8 -118C0 -104 4 -88 4 -66C10 -76 18 -84 30 -92L36 -86C20 -66 12 -44 16 0Z" fill="#31a550"/><ellipse cx="-36" cy="-94" rx="26" ry="10" fill="#31a550"/><ellipse cx="-12" cy="-124" rx="32" ry="12" fill="#31a550"/><ellipse cx="36" cy="-98" rx="28" ry="10" fill="#31a550"/></g><g transform="translate(808 372) scale(0.8)"><path d="M-14 0C-10 -40 -16 -60 -34 -84L-26 -88C-14 -72 -8 -68 -6 -60C-4 -80 -8 -100 -16 -116L-8 -118C0 -104 4 -88 4 -66C10 -76 18 -84 30 -92L36 -86C20 -66 12 -44 16 0Z" fill="#31a550"/><ellipse cx="-36" cy="-94" rx="26" ry="10" fill="#31a550"/><ellipse cx="-12" cy="-124" rx="32" ry="12" fill="#31a550"/><ellipse cx="36" cy="-98" rx="28" ry="10" fill="#31a550"/></g><path d="M0 376C200 352 380 388 560 372C720 358 840 372 960 364V520H0Z" fill="#008b3a"/><rect y="432" width="960" height="88" fill="#121414"/><path d="M0 476H960" stroke="#ffffff" stroke-width="4" stroke-dasharray="48 40" stroke-opacity=".7"/>';

function AgencyScenery({
	children,
	className,
}: {
	children?: ReactNode;
	className?: string;
}) {
	return (
		<div
			data-slot="agency-scenery"
			className={cn(
				"relative isolate flex min-h-80 flex-col overflow-hidden rounded-xl bg-[#cdeed4] text-[#121414]",
				className,
			)}
		>
			<svg
				aria-hidden="true"
				focusable="false"
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 960 520"
				preserveAspectRatio="xMidYMax slice"
				className="absolute inset-0 -z-10 size-full"
				dangerouslySetInnerHTML={{ __html: SCENERY }}
			/>
			<div className="relative flex-1 p-6 md:p-8">{children}</div>
			<span
				aria-hidden="true"
				className="pointer-events-none absolute bottom-[10%] left-1/2 w-3/5 max-w-md -translate-x-1/2"
			>
				<VehicleIllustration drawing="suv" shade="white" />
			</span>
		</div>
	);
}

export { AgencyScenery };
