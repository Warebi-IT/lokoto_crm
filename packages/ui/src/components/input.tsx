import { cn } from "@crm/ui/lib/utils";
import * as React from "react";

const Input = React.forwardRef<
	HTMLInputElement,
	React.ComponentProps<"input"> & {
		density?: "default" | "sm";
	}
>(({ className, type, density = "default", ...props }, ref) => {
	return (
		<input
			ref={ref}
			type={type}
			data-slot="input"
			className={cn(
				"w-full min-w-0 rounded-md border border-input bg-card text-foreground text-sm leading-6 transition-colors duration-150 outline-hidden file:inline-flex file:h-8 file:border-0 file:bg-transparent file:font-medium file:text-foreground file:text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring focus-visible:outline-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 aria-invalid:border-destructive pointer-coarse:text-base",
				density === "sm"
					? "h-8 px-2 pointer-coarse:h-11"
					: "h-12 px-4",
				className,
			)}
			{...props}
		/>
	);
});
Input.displayName = "Input";

export { Input };
