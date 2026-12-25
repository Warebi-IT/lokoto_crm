import type { RentalContractStatus } from "@crm/db/enums";
import { StatusIndicator } from "@crm/ui/components/status-indicator";
import { rentalStatusPresentation } from "@/lib/rental-status";

export function RentalStatusIndicator({
	status,
	className,
}: {
	status: RentalContractStatus;
	className?: string;
}) {
	const { label, tone, icon } = rentalStatusPresentation(status);
	return (
		<StatusIndicator
			tone={tone}
			icon={icon}
			label={label}
			className={className}
		/>
	);
}
