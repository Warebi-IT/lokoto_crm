"use client";

import { Button } from "@crm/ui/components/button";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { CalendarPlanningView } from "./calendar-planning-view";
import { DayListView } from "./day-list-view";
import { VehiclePlanningView } from "./vehicle-planning-view";

type Mode = "calendar" | "vehicles";

export function PlanningView({ initialStart }: { initialStart: string }) {
	const [mode, setMode] = useState<Mode>("vehicles");

	return (
		<>
			<div className="md:hidden">
				<DayListView />
			</div>
			<div className="hidden min-h-0 flex-1 flex-col gap-4 md:flex">
				<div className="inline-flex w-fit rounded-full border p-1">
					<Button
						variant={mode === "vehicles" ? "secondary" : "ghost"}
						size="sm"
						aria-pressed={mode === "vehicles"}
						onClick={() => setMode("vehicles")}
					>
						{t.planning.planningVehicules}
					</Button>
					<Button
						variant={mode === "calendar" ? "secondary" : "ghost"}
						size="sm"
						aria-pressed={mode === "calendar"}
						onClick={() => setMode("calendar")}
					>
						{t.planning.calendrier}
					</Button>
				</div>

				{mode === "calendar" ? (
					<CalendarPlanningView initialStart={initialStart} />
				) : (
					<VehiclePlanningView initialStart={initialStart} />
				)}
			</div>
		</>
	);
}
