import { agentCost } from "./fr/agent-cost";
import { audit } from "./fr/audit";
import { auth } from "./fr/auth";
import { availability } from "./fr/availability";
import { billing } from "./fr/billing";
import { bookings } from "./fr/bookings";
import { clients } from "./fr/clients";
import { common } from "./fr/common";
import { connections } from "./fr/connections";
import { contactPage } from "./fr/contact-page";
import { contactSheet } from "./fr/contact-sheet";
import { contacts } from "./fr/contacts";
import { contractPage } from "./fr/contract-page";
import { contractSheet } from "./fr/contract-sheet";
import { damage } from "./fr/damage";
import { dashboard } from "./fr/dashboard";
import { empty } from "./fr/empty";
import { fields } from "./fr/fields";
import { finance } from "./fr/finance";
import { fleet } from "./fr/fleet";
import { handover } from "./fr/handover";
import { home } from "./fr/home";
import { indicators } from "./fr/indicators";
import { inscription } from "./fr/inscription";
import { legal } from "./fr/legal";
import { marketplace } from "./fr/marketplace";
import { navigation } from "./fr/navigation";
import { planning } from "./fr/planning";
import { publicPage } from "./fr/public-page";
import { rentalContracts } from "./fr/rental-contracts";
import { settings } from "./fr/settings";
import { sso } from "./fr/sso";
import { team } from "./fr/team";
import { timeline } from "./fr/timeline";
import { vehiclePage } from "./fr/vehicle-page";
import { vehicleSheet } from "./fr/vehicle-sheet";
import { vehicles } from "./fr/vehicles";
import { verification } from "./fr/verification";

export const fr = {
	agentCost,
	auth,
	availability,
	billing,
	bookings,
	clients,
	common,
	connections,
	contactPage,
	contactSheet,
	contacts,
	contractPage,
	contractSheet,
	damage,
	empty,
	dashboard,
	fields,
	finance,
	fleet,
	handover,
	home,
	indicators,
	marketplace,
	navigation,
	planning,
	publicPage,
	audit,
	rentalContracts,
	settings,
	sso,
	timeline,
	vehiclePage,
	vehicleSheet,
	vehicles,
	verification,
	legal,
	team,
	inscription,
} as const;

export const t = fr;
