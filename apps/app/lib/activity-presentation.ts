import ArrowRight from "@carbon/icons-react/es/ArrowRight";
import Chat from "@carbon/icons-react/es/Chat";
import Email from "@carbon/icons-react/es/Email";
import Events from "@carbon/icons-react/es/Events";
import MagicWand from "@carbon/icons-react/es/MagicWand";
import Phone from "@carbon/icons-react/es/Phone";
import Task from "@carbon/icons-react/es/Task";
import type { ActivityType } from "@crm/db/enums";
import type { CarbonIcon } from "@crm/ui/components/icon";
import { t } from "@/lib/i18n";

const PRESENTATION: Record<ActivityType, { icon: CarbonIcon; label: string }> =
	{
		NOTE: { icon: Chat, label: t.common.note },
		CALL: { icon: Phone, label: t.common.appel },
		EMAIL: { icon: Email, label: t.common.eMail },
		MEETING: { icon: Events, label: t.common.rendezVous },
		TASK: { icon: Task, label: t.common.tache },
		STAGE_CHANGE: { icon: ArrowRight, label: t.common.changementDeStatut },
		ENRICHMENT: { icon: MagicWand, label: t.common.enrichissement },
	};

export function activityLabel(type: ActivityType): string {
	return PRESENTATION[type].label;
}

export function activityIcon(type: ActivityType): CarbonIcon {
	return PRESENTATION[type].icon;
}
