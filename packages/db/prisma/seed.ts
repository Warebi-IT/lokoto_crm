import { db } from "../src/client";
import {
	ActivityType,
	ChargeFrequency,
	ClientStatus,
	ClientVerification,
	DepositMethod,
	DepositStatus,
	DriverRole,
	FinancingType,
	FuelLevel,
	HandoverPlace,
	IdentityDocumentType,
	IncidentType,
	InspectionType,
	InsuranceClaimStatus,
	MaintenanceType,
	type MarketCategory,
	PaymentMethod,
	PaymentStatus,
	PaymentType,
	RentalChannel,
	RentalContractStatus,
	ResponsibleParty,
	VehicleStatus,
	VehicleType,
} from "../src/generated/prisma/enums";
import { encryptIdentity } from "../src/identity-crypto";
import { normalizePhone } from "../src/phone";
import { settingsId } from "../src/settings";
import { requireTenant, runInTenant } from "../src/tenant";
import { markOnboarded } from "../src/workspace";

const DEMO_SLUG = "demo";
const DEMO_NAME = "Dakar Auto Location (démo)";
const DEMO_MARKER = "lokoto-demo";
const DEMO_ID = "demo-agency";

const HOUR_MS = 60 * 60 * 1000;
const NOW = new Date();
const TODAY = Date.UTC(
	NOW.getUTCFullYear(),
	NOW.getUTCMonth(),
	NOW.getUTCDate(),
);

function at(days: number, hour: number, minute = 0): Date {
	return new Date(
		TODAY + days * 24 * HOUR_MS + hour * HOUR_MS + minute * 60_000,
	);
}

function hoursAgo(hours: number): Date {
	return new Date(NOW.getTime() - hours * HOUR_MS);
}

function laterToday(extraHours: number): number {
	return Math.min(NOW.getUTCHours() + extraHours, 23);
}

function hhmm(date: Date): string {
	return date.toISOString().slice(11, 16);
}

function fcfa(amount: number) {
	return {
		currency: "XOF",
		baseAmount: amount,
		baseCurrency: "XOF",
		fxRate: 1,
		fxRateAt: NOW,
	};
}

const STAFF = [
	{
		id: "demo-user-gerant",
		name: "Awa Diop",
		email: "gerant@demo.lokoto",
		role: "owner",
	},
	{
		id: "demo-user-employe",
		name: "Ibrahima Fall",
		email: "employe@demo.lokoto",
		role: "member",
	},
] as const;

function withMarker(metadata: string | null): string {
	let current: Record<string, unknown> = {};
	try {
		const parsed: unknown = metadata ? JSON.parse(metadata) : {};
		if (parsed && typeof parsed === "object") {
			current = parsed as Record<string, unknown>;
		}
	} catch {}
	return JSON.stringify({ ...current, seed: DEMO_MARKER });
}

async function resolveDemoAgency(): Promise<string> {
	const bySlug = await db.organization.findUnique({
		where: { slug: DEMO_SLUG },
		select: { id: true, name: true, metadata: true },
	});

	if (
		bySlug &&
		bySlug.name !== DEMO_NAME &&
		!bySlug.metadata?.includes(DEMO_MARKER)
	) {
		throw new Error(
			`L’adresse « ${DEMO_SLUG} » appartient déjà à l’agence « ${bySlug.name} », qui n’est pas la démo. Rien n’a été modifié.`,
		);
	}

	const profile = {
		name: DEMO_NAME,
		metadata: markOnboarded(withMarker(bySlug?.metadata ?? null), NOW),
		city: "Dakar",
		district: "Mermoz",
		address: "Route de Ouakam, Mermoz",
		phone: "+221 77 000 00 00",
		openingHours: "Lundi à samedi, 8:00 à 19:00",
		publicPageEnabled: true,
		airportDeliveryFee: 15_000,
		addressDeliveryFee: 5_000,
	};

	const agency = bySlug
		? await db.organization.update({
				where: { id: bySlug.id },
				data: profile,
				select: { id: true },
			})
		: await db.organization.create({
				data: {
					id: DEMO_ID,
					slug: DEMO_SLUG,
					createdAt: NOW,
					joinCode: "LOKOTO-DEMO",
					...profile,
				},
				select: { id: true },
			});

	return agency.id;
}

async function seedStaff(
	agencyId: string,
): Promise<{ gerant: string; employe: string }> {
	const ids: string[] = [];

	for (const person of STAFF) {
		const user = await db.user.upsert({
			where: { email: person.email },
			create: {
				id: person.id,
				name: person.name,
				email: person.email,
				emailVerified: true,
				updatedAt: NOW,
			},
			update: {},
			select: { id: true },
		});

		await db.member.upsert({
			where: {
				organizationId_userId: { organizationId: agencyId, userId: user.id },
			},
			create: {
				id: `${person.id}-member`,
				organizationId: agencyId,
				userId: user.id,
				role: person.role,
				createdAt: NOW,
			},
			update: {},
		});

		ids.push(user.id);
	}

	return { gerant: ids[0] as string, employe: ids[1] as string };
}

type ClientSpec = {
	key: string;
	firstName: string;
	lastName: string;
	gender?: "H" | "F";
	phone: string;
	email?: string;
	verified?: boolean;
	suspended?: string;
};

const CLIENTS: readonly ClientSpec[] = [
	{
		key: "aminata",
		firstName: "Aminata",
		lastName: "Ndiaye",
		gender: "F",
		phone: "+221 77 412 18 30",
		email: "aminata.ndiaye@example.sn",
		verified: true,
	},
	{
		key: "cheikh",
		firstName: "Cheikh",
		lastName: "Mbaye",
		phone: "+221 78 220 41 07",
		verified: true,
	},
	{
		key: "fatou",
		firstName: "Fatou",
		lastName: "Sow",
		gender: "F",
		phone: "+221 76 315 62 44",
		email: "fatou.sow@example.sn",
		verified: true,
	},
	{
		key: "mamadou",
		firstName: "Mamadou",
		lastName: "Diallo",
		phone: "+221 77 508 33 19",
		verified: true,
	},
	{
		key: "khady",
		firstName: "Khady",
		lastName: "Faye",
		gender: "F",
		phone: "+221 70 641 25 88",
		verified: true,
	},
	{
		key: "ousmane",
		firstName: "Ousmane",
		lastName: "Gueye",
		phone: "+221 77 733 90 12",
		verified: true,
	},
	{
		key: "mariama",
		firstName: "Mariama",
		lastName: "Ba",
		gender: "F",
		phone: "+221 78 119 47 63",
		email: "mariama.ba@example.sn",
	},
	{
		key: "pape",
		firstName: "Pape",
		lastName: "Seck",
		phone: "+221 76 902 14 55",
		verified: true,
	},
	{
		key: "adama",
		firstName: "Adama",
		lastName: "Cissé",
		phone: "+221 77 260 71 38",
		verified: true,
	},
	{
		key: "ndeye",
		firstName: "Ndèye",
		lastName: "Thiam",
		gender: "F",
		phone: "+221 70 384 52 06",
		verified: true,
	},
	{
		key: "lamine",
		firstName: "Lamine",
		lastName: "Kane",
		phone: "+221 77 845 03 71",
		suspended:
			"Véhicule rendu avec trois jours de retard sans prévenir, caution contestée.",
	},
	{
		key: "sokhna",
		firstName: "Sokhna",
		lastName: "Diagne",
		gender: "F",
		phone: "+221 78 571 66 29",
		email: "sokhna.diagne@example.sn",
		verified: true,
	},
	{
		key: "moustapha",
		firstName: "Moustapha",
		lastName: "Camara",
		phone: "+221 76 418 20 93",
	},
	{
		key: "rokhaya",
		firstName: "Rokhaya",
		lastName: "Sarr",
		gender: "F",
		phone: "+221 77 196 84 50",
		verified: true,
	},
];

async function seedClients(): Promise<Map<string, string>> {
	const ids = new Map<string, string>();

	for (const [index, client] of CLIENTS.entries()) {
		const phoneNormalized = normalizePhone(client.phone);
		const identity = client.verified
			? {
					identityDocumentType: IdentityDocumentType.NATIONAL_ID,
					identityDocumentNumber: encryptIdentity(
						String(1752019840000 + index * 7919),
					),
					licenseNumber: encryptIdentity(`SN-DK-${204810 + index * 37}`),
					licenseExpiresAt: at(400 + index * 30, 0),
					verification: ClientVerification.VERIFIED,
				}
			: {};
		const data = {
			firstName: client.firstName,
			lastName: client.lastName,
			gender: client.gender ?? "H",
			email: client.email ?? null,
			phone: client.phone,
			phoneNormalized,
			...identity,
			status: client.suspended ? ClientStatus.SUSPENDED : ClientStatus.ACTIVE,
			suspensionReason: client.suspended ?? null,
		};

		const existing = await db.contact.findFirst({
			where: { phoneNormalized },
			select: { id: true },
		});

		const row = existing
			? await db.contact.update({
					where: { id: existing.id },
					data,
					select: { id: true },
				})
			: await db.contact.create({
					data: { ...data, createdAt: at(-120 + index * 6, 10) },
					select: { id: true },
				});

		ids.set(client.key, row.id);
	}

	return ids;
}

const CATEGORIES = [
	{
		key: "citadine",
		name: "Citadine",
		rate: 20_000,
		deposit: 100_000,
		km: 200,
	},
	{
		key: "berline",
		name: "Berline",
		rate: 30_000,
		deposit: 150_000,
		km: 200,
	},
	{
		key: "suv",
		name: "SUV et pick-up",
		rate: 45_000,
		deposit: 250_000,
		km: 250,
	},
	{
		key: "moto",
		name: "Moto et scooter",
		rate: 7_000,
		deposit: 30_000,
		km: 150,
	},
	{
		key: "transport",
		name: "Minibus et camion",
		rate: 80_000,
		deposit: 300_000,
		km: 250,
	},
] as const;

type CategoryKey = (typeof CATEGORIES)[number]["key"];

type VehicleSpec = {
	key: string;
	type: VehicleType;
	market?: MarketCategory;
	category: CategoryKey;
	make: string;
	model: string;
	year: number;
	plate: string;
	color: string;
	seats: number;
	rate: number;
	mileage: number;
	status?: VehicleStatus;
	insuranceDays: number;
	inspectionDays: number;
};

const VEHICLES: readonly VehicleSpec[] = [
	{
		key: "yaris",
		type: VehicleType.CAR,
		market: "CITY_CAR",
		category: "citadine",
		make: "Toyota",
		model: "Yaris",
		year: 2021,
		plate: "DK-3388-AD",
		color: "Blanc",
		seats: 5,
		rate: 20_000,
		mileage: 64_000,
		insuranceDays: 140,
		inspectionDays: 90,
	},
	{
		key: "i10",
		type: VehicleType.CAR,
		market: "CITY_CAR",
		category: "citadine",
		make: "Hyundai",
		model: "Grand i10",
		year: 2022,
		plate: "DK-1907-BF",
		color: "Rouge",
		seats: 5,
		rate: 18_000,
		mileage: 41_000,
		insuranceDays: 9,
		inspectionDays: 200,
	},
	{
		key: "corolla",
		type: VehicleType.CAR,
		market: "SEDAN",
		category: "berline",
		make: "Toyota",
		model: "Corolla",
		year: 2021,
		plate: "DK-1234-AA",
		color: "Gris",
		seats: 5,
		rate: 30_000,
		mileage: 38_000,
		insuranceDays: 220,
		inspectionDays: 6,
	},
	{
		key: "elantra",
		type: VehicleType.CAR,
		market: "SEDAN",
		category: "berline",
		make: "Hyundai",
		model: "Elantra",
		year: 2020,
		plate: "DK-2650-AE",
		color: "Noir",
		seats: 5,
		rate: 30_000,
		mileage: 72_000,
		insuranceDays: -4,
		inspectionDays: 120,
	},
	{
		key: "tucson",
		type: VehicleType.CAR,
		market: "SUV",
		category: "suv",
		make: "Hyundai",
		model: "Tucson",
		year: 2022,
		plate: "DK-3120-AC",
		color: "Bleu",
		seats: 5,
		rate: 45_000,
		mileage: 33_000,
		insuranceDays: 300,
		inspectionDays: 160,
	},
	{
		key: "prado",
		type: VehicleType.CAR,
		market: "SUV",
		category: "suv",
		make: "Toyota",
		model: "Land Cruiser Prado",
		year: 2020,
		plate: "DK-4077-AG",
		color: "Beige",
		seats: 7,
		rate: 70_000,
		mileage: 98_000,
		insuranceDays: 180,
		inspectionDays: 45,
		status: VehicleStatus.MAINTENANCE,
	},
	{
		key: "hilux",
		type: VehicleType.CAR,
		market: "PICKUP",
		category: "suv",
		make: "Toyota",
		model: "Hilux",
		year: 2022,
		plate: "DK-2201-AB",
		color: "Blanc",
		seats: 5,
		rate: 50_000,
		mileage: 21_000,
		insuranceDays: 260,
		inspectionDays: 210,
	},
	{
		key: "djakarta",
		type: VehicleType.MOTORCYCLE,
		category: "moto",
		make: "Suzuki",
		model: "Djakarta 125",
		year: 2023,
		plate: "DK-4410-MB",
		color: "Rouge",
		seats: 2,
		rate: 7_000,
		mileage: 9_000,
		insuranceDays: 150,
		inspectionDays: 150,
	},
	{
		key: "wego",
		type: VehicleType.SCOOTER,
		category: "moto",
		make: "TVS",
		model: "Wego",
		year: 2023,
		plate: "DK-5502-SC",
		color: "Jaune",
		seats: 2,
		rate: 5_000,
		mileage: 4_000,
		insuranceDays: 330,
		inspectionDays: 330,
	},
	{
		key: "sprinter",
		type: VehicleType.MINIBUS,
		category: "transport",
		make: "Mercedes-Benz",
		model: "Sprinter",
		year: 2021,
		plate: "DK-7002-TP",
		color: "Blanc",
		seats: 16,
		rate: 90_000,
		mileage: 55_000,
		insuranceDays: 120,
		inspectionDays: 60,
	},
	{
		key: "master",
		type: VehicleType.TRUCK,
		category: "transport",
		make: "Renault",
		model: "Master",
		year: 2019,
		plate: "DK-6011-CT",
		color: "Blanc",
		seats: 3,
		rate: 60_000,
		mileage: 92_000,
		insuranceDays: 90,
		inspectionDays: 30,
		status: VehicleStatus.OUT_OF_SERVICE,
	},
	{
		key: "coaster",
		type: VehicleType.MINIBUS,
		category: "transport",
		make: "Toyota",
		model: "Coaster",
		year: 2018,
		plate: "DK-7110-TP",
		color: "Bleu",
		seats: 30,
		rate: 100_000,
		mileage: 103_000,
		insuranceDays: 200,
		inspectionDays: 100,
	},
];

type SeededVehicle = { id: string; rate: number; spec: VehicleSpec };

async function seedCategories(): Promise<Map<CategoryKey, string>> {
	const ids = new Map<CategoryKey, string>();

	for (const category of CATEGORIES) {
		const values = {
			dailyRate: category.rate,
			depositAmount: category.deposit,
			mileageIncludedPerDay: category.km,
			currency: "XOF",
		};
		const row = await db.vehicleCategory.upsert({
			where: {
				organizationId_name: {
					organizationId: requireTenant(),
					name: category.name,
				},
			},
			create: { name: category.name, ...values },
			update: values,
			select: { id: true },
		});
		ids.set(category.key, row.id);
	}

	return ids;
}

async function seedVehicles(): Promise<Map<string, SeededVehicle>> {
	const categories = await seedCategories();
	const vehicles = new Map<string, SeededVehicle>();

	for (const [index, spec] of VEHICLES.entries()) {
		const values = {
			type: spec.type,
			marketCategory: spec.market ?? null,
			make: spec.make,
			model: spec.model,
			year: spec.year,
			color: spec.color,
			seats: spec.seats,
			status: spec.status ?? VehicleStatus.AVAILABLE,
			dailyRate: spec.rate,
			...fcfa(spec.rate),
			mileage: spec.mileage,
			insurancePolicyNumber: `AXA-SN-${310200 + index * 13}`,
			insuranceExpiresAt: at(spec.insuranceDays, 0),
			registrationExpiresAt: at(400 + index * 11, 0),
			technicalInspectionExpiresAt: at(spec.inspectionDays, 0),
			roadTaxExpiresAt: at(250 + index * 7, 0),
			categoryId: categories.get(spec.category) ?? null,
			nextMaintenanceAtKm: Math.ceil((spec.mileage + 4_000) / 5_000) * 5_000,
		};

		const row = await db.vehicle.upsert({
			where: {
				organizationId_plateNumber: {
					organizationId: requireTenant(),
					plateNumber: spec.plate,
				},
			},
			create: {
				plateNumber: spec.plate,
				createdAt: at(-400 + index * 20, 9),
				...values,
			},
			update: values,
			select: { id: true },
		});

		vehicles.set(spec.key, { id: row.id, rate: spec.rate, spec });
	}

	return vehicles;
}

type ContractPlan = {
	key: string;
	vehicle: string;
	client: string;
	status: RentalContractStatus;
	start: Date;
	end: Date;
	channel?: RentalChannel;
	createdAt: Date;
	paid: "all" | "part" | "none";
	pickupPlace?: HandoverPlace;
	flightNumber?: string;
	notes?: string;
	cancelledReason?: string;
};

function plans(): ContractPlan[] {
	const departureHour = laterToday(1);
	const returnHour = laterToday(2);

	return [
		{
			key: "demande",
			vehicle: "tucson",
			client: "mariama",
			status: RentalContractStatus.DRAFT,
			channel: RentalChannel.ONLINE,
			start: at(1, 10),
			end: at(4, 10),
			createdAt: hoursAgo(2),
			paid: "none",
			pickupPlace: HandoverPlace.AIRPORT,
			flightNumber: "AF718",
			notes: "Arrivée à l’aéroport Blaise-Diagne, deux valises.",
		},
		{
			key: "depart",
			vehicle: "corolla",
			client: "aminata",
			status: RentalContractStatus.RESERVED,
			start: at(0, departureHour),
			end: at(3, departureHour),
			createdAt: at(-4, 11),
			paid: "part",
		},
		{
			key: "retour",
			vehicle: "yaris",
			client: "cheikh",
			status: RentalContractStatus.ACTIVE,
			start: at(-3, 9),
			end: at(0, returnHour),
			createdAt: at(-6, 15),
			paid: "all",
		},
		{
			key: "retard",
			vehicle: "hilux",
			client: "khady",
			status: RentalContractStatus.LATE,
			start: at(-6, 9),
			end: at(-1, 18),
			createdAt: at(-8, 10),
			paid: "part",
		},
		{
			key: "en-cours",
			vehicle: "sprinter",
			client: "ousmane",
			status: RentalContractStatus.ACTIVE,
			start: at(-1, 8),
			end: at(4, 18),
			createdAt: at(-5, 9),
			paid: "part",
		},
		{
			key: "moto",
			vehicle: "djakarta",
			client: "pape",
			status: RentalContractStatus.ACTIVE,
			start: at(-2, 9),
			end: at(5, 9),
			createdAt: at(-3, 9),
			paid: "all",
		},
		{
			key: "reserve",
			vehicle: "i10",
			client: "sokhna",
			status: RentalContractStatus.RESERVED,
			start: at(3, 9),
			end: at(5, 18),
			createdAt: at(-1, 16),
			paid: "none",
		},
		{
			key: "reserve-2",
			vehicle: "coaster",
			client: "ndeye",
			status: RentalContractStatus.RESERVED,
			start: at(6, 7),
			end: at(7, 20),
			createdAt: at(-2, 12),
			paid: "part",
		},
		{
			key: "fini-1",
			vehicle: "corolla",
			client: "mamadou",
			status: RentalContractStatus.COMPLETED,
			start: at(-20, 9),
			end: at(-16, 18),
			createdAt: at(-23, 10),
			paid: "all",
		},
		{
			key: "fini-2",
			vehicle: "tucson",
			client: "fatou",
			status: RentalContractStatus.COMPLETED,
			start: at(-14, 9),
			end: at(-11, 18),
			createdAt: at(-16, 10),
			paid: "all",
		},
		{
			key: "fini-3",
			vehicle: "sprinter",
			client: "rokhaya",
			status: RentalContractStatus.COMPLETED,
			start: at(-35, 7),
			end: at(-33, 20),
			createdAt: at(-40, 10),
			paid: "all",
		},
		{
			key: "fini-4",
			vehicle: "yaris",
			client: "adama",
			status: RentalContractStatus.COMPLETED,
			start: at(-9, 9),
			end: at(-7, 18),
			createdAt: at(-10, 10),
			paid: "all",
		},
		{
			key: "fini-5",
			vehicle: "hilux",
			client: "lamine",
			status: RentalContractStatus.COMPLETED,
			start: at(-50, 9),
			end: at(-44, 18),
			createdAt: at(-52, 10),
			paid: "all",
		},
		{
			key: "annule",
			vehicle: "elantra",
			client: "moustapha",
			status: RentalContractStatus.CANCELLED,
			start: at(-5, 9),
			end: at(-3, 18),
			createdAt: at(-9, 10),
			paid: "none",
			cancelledReason: "Le client ne s’est pas présenté.",
		},
	];
}

type SeededContract = ContractPlan & {
	id: string;
	vehicleId: string;
	contactId: string;
	ownerId: string;
	odometer: number;
	total: number;
	deposit: number;
	days: number;
};

const ON_ROAD: RentalContractStatus[] = [
	RentalContractStatus.ACTIVE,
	RentalContractStatus.LATE,
];

function hasStarted(status: RentalContractStatus): boolean {
	return ON_ROAD.includes(status) || status === RentalContractStatus.COMPLETED;
}

async function seedContracts(
	vehicles: Map<string, SeededVehicle>,
	clients: Map<string, string>,
	staff: { gerant: string; employe: string },
): Promise<SeededContract[]> {
	const seeded: SeededContract[] = [];
	const deposits = new Map<string, number>(
		CATEGORIES.map((c) => [c.key, c.deposit]),
	);

	for (const [index, plan] of plans().entries()) {
		const vehicle = vehicles.get(plan.vehicle);
		const contactId = clients.get(plan.client);
		if (!vehicle || !contactId) continue;

		const days = Math.max(
			1,
			Math.ceil((plan.end.getTime() - plan.start.getTime()) / (24 * HOUR_MS)),
		);
		const deliveryFee = plan.pickupPlace === HandoverPlace.AIRPORT ? 15_000 : 0;
		const total = vehicle.rate * days + deliveryFee;
		const deposit = deposits.get(vehicle.spec.category) ?? 100_000;
		const ownerId = index % 3 === 2 ? staff.employe : staff.gerant;
		const started = hasStarted(plan.status);
		const completed = plan.status === RentalContractStatus.COMPLETED;
		const cancelled = plan.status === RentalContractStatus.CANCELLED;
		const odometer = vehicle.spec.mileage - 600;
		const id = `demo-contract-${plan.key}`;

		const values = {
			vehicleId: vehicle.id,
			contactId,
			ownerId,
			status: plan.status,
			channel: plan.channel ?? RentalChannel.AGENT,
			startDate: plan.start,
			endDate: plan.end,
			pickupTime: hhmm(plan.start),
			returnTime: hhmm(plan.end),
			pickupPlace: plan.pickupPlace ?? HandoverPlace.AGENCY,
			returnPlace: plan.pickupPlace ?? HandoverPlace.AGENCY,
			flightNumber: plan.flightNumber ?? null,
			deliveryFee,
			notes: plan.notes ?? null,
			actualPickupAt: started ? plan.start : null,
			actualReturnAt: completed ? plan.end : null,
			pricePerDay: vehicle.rate,
			totalAmount: total,
			...fcfa(total),
			mileageIncludedPerDay: 200,
			extraMileageFeePerKm: 150,
			mileageAtPickup: started ? odometer : null,
			mileageAtReturn: completed ? odometer + 180 * days : null,
			fuelLevelAtPickup: started ? FuelLevel.FULL : null,
			fuelLevelAtReturn: completed ? FuelLevel.THREE_QUARTER : null,
			depositAmount: deposit,
			depositCurrency: "XOF",
			depositMethod:
				index % 2 === 0 ? DepositMethod.CASH : DepositMethod.MOBILE_MONEY,
			depositStatus:
				completed || cancelled ? DepositStatus.RETURNED : DepositStatus.HELD,
			depositReturnedAmount: completed || cancelled ? deposit : null,
			depositReturnedAt: completed || cancelled ? plan.end : null,
			cancelledAt: cancelled ? at(-6, 10) : null,
			cancelledReason: plan.cancelledReason ?? null,
			signedAt: started ? plan.start : null,
			consentAt: plan.channel === RentalChannel.ONLINE ? plan.createdAt : null,
			createdAt: plan.createdAt,
		};

		await db.rentalContract.upsert({
			where: { id },
			create: { id, ...values },
			update: values,
		});

		await db.rentalContractDriver.upsert({
			where: { contractId_contactId: { contractId: id, contactId } },
			create: { contractId: id, contactId, role: DriverRole.PRIMARY },
			update: {},
		});

		seeded.push({
			...plan,
			id,
			vehicleId: vehicle.id,
			contactId,
			ownerId,
			odometer,
			total,
			deposit,
			days,
		});
	}

	for (const vehicle of vehicles.values()) {
		const onRoad = seeded.some(
			(c) => c.vehicleId === vehicle.id && ON_ROAD.includes(c.status),
		);
		await db.vehicle.update({
			where: { id: vehicle.id },
			data: {
				status: onRoad
					? VehicleStatus.RENTED
					: (vehicle.spec.status ?? VehicleStatus.AVAILABLE),
			},
		});
	}

	return seeded;
}

async function seedPayments(contracts: SeededContract[]): Promise<number> {
	let count = 0;

	for (const contract of contracts) {
		if (contract.paid === "none") continue;

		const share =
			contract.paid === "all"
				? contract.total
				: Math.round(contract.total / 2 / 1000) * 1000;
		const paidAt =
			contract.status === RentalContractStatus.RESERVED
				? contract.createdAt
				: contract.start;
		const method =
			contract.days % 2 === 0 ? PaymentMethod.WAVE : PaymentMethod.ORANGE_MONEY;

		const rows = [
			{
				id: `${contract.id}-loyer`,
				type: PaymentType.RENTAL_FEE,
				amount: share,
				method,
				reference: `${method}-${contract.key.toUpperCase()}`,
			},
			{
				id: `${contract.id}-caution`,
				type: PaymentType.DEPOSIT,
				amount: contract.deposit,
				method: PaymentMethod.CASH,
				reference: null,
			},
		];

		for (const row of rows) {
			const values = {
				rentalContractId: contract.id,
				type: row.type,
				amount: row.amount,
				...fcfa(row.amount),
				method: row.method,
				status: PaymentStatus.COMPLETED,
				reference: row.reference,
				paidAt,
				recordedById: contract.ownerId,
			};
			await db.payment.upsert({
				where: { id: row.id },
				create: { id: row.id, ...values },
				update: values,
			});
			count += 1;
		}
	}

	return count;
}

async function seedInspections(contracts: SeededContract[]): Promise<number> {
	let count = 0;

	for (const contract of contracts) {
		if (!hasStarted(contract.status)) continue;

		const out = {
			rentalContractId: contract.id,
			type: InspectionType.CHECK_OUT,
			odometer: contract.odometer,
			fuelLevel: FuelLevel.FULL,
			inspectedById: contract.ownerId,
			inspectedAt: contract.start,
		};
		await db.vehicleInspection.upsert({
			where: { id: `${contract.id}-depart` },
			create: { id: `${contract.id}-depart`, ...out },
			update: out,
		});
		count += 1;

		if (contract.status !== RentalContractStatus.COMPLETED) continue;

		const back = {
			rentalContractId: contract.id,
			type: InspectionType.CHECK_IN,
			odometer: contract.odometer + 180 * contract.days,
			fuelLevel: FuelLevel.THREE_QUARTER,
			damageNotes:
				contract.key === "fini-2"
					? "Rayure légère sur le pare-chocs arrière."
					: null,
			inspectedById: contract.ownerId,
			inspectedAt: contract.end,
		};
		await db.vehicleInspection.upsert({
			where: { id: `${contract.id}-retour` },
			create: { id: `${contract.id}-retour`, ...back },
			update: back,
		});
		count += 1;
	}

	return count;
}

async function seedFleetUpkeep(
	vehicles: Map<string, SeededVehicle>,
	contracts: SeededContract[],
	staff: { gerant: string },
): Promise<number> {
	const id = (key: string) => vehicles.get(key)?.id;
	let count = 0;

	const scratched = contracts.find((c) => c.key === "fini-2");
	if (scratched) {
		const values = {
			vehicleId: scratched.vehicleId,
			rentalContractId: scratched.id,
			type: IncidentType.DAMAGE,
			reportedAt: scratched.end,
			reportedById: staff.gerant,
			description:
				"Rayure légère sur le pare-chocs arrière, constatée au retour.",
			responsibleParty: ResponsibleParty.CLIENT,
			insuranceStatus: InsuranceClaimStatus.NOT_FILED,
			estimatedCost: 40_000,
			actualCost: 35_000,
			currency: "XOF",
			resolvedAt: at(-9, 12),
		};
		await db.incident.upsert({
			where: { id: "demo-incident-rayure" },
			create: { id: "demo-incident-rayure", ...values },
			update: values,
		});
		count += 1;
	}

	const master = id("master");
	if (master) {
		const values = {
			vehicleId: master,
			type: IncidentType.BREAKDOWN,
			reportedAt: at(-2, 8),
			reportedById: staff.gerant,
			description: "Ne démarre plus, batterie à remplacer. Au garage.",
			responsibleParty: ResponsibleParty.AGENCY,
			insuranceStatus: InsuranceClaimStatus.NOT_FILED,
			estimatedCost: 85_000,
			currency: "XOF",
		};
		await db.incident.upsert({
			where: { id: "demo-incident-batterie" },
			create: { id: "demo-incident-batterie", ...values },
			update: values,
		});
		count += 1;
	}

	const maintenance = [
		{
			id: "demo-entretien-vidange",
			vehicle: "corolla",
			type: MaintenanceType.SCHEDULED,
			description: "Vidange et filtre à huile",
			completedAt: at(-15, 10),
			scheduledAtDate: null,
			scheduledAtKm: null,
			blocksAvailability: false,
			cost: 35_000,
			mechanic: "Garage Diallo, Grand-Yoff",
		},
		{
			id: "demo-entretien-prado",
			vehicle: "prado",
			type: MaintenanceType.REPAIR,
			description: "Remplacement des plaquettes et des disques avant",
			completedAt: null,
			scheduledAtDate: at(2, 9),
			scheduledAtKm: null,
			blocksAvailability: true,
			cost: 180_000,
			mechanic: "Garage Diallo, Grand-Yoff",
		},
		{
			id: "demo-entretien-sprinter",
			vehicle: "sprinter",
			type: MaintenanceType.SCHEDULED,
			description: "Révision des 60 000 km",
			completedAt: null,
			scheduledAtDate: at(12, 9),
			scheduledAtKm: 60_000,
			blocksAvailability: false,
			cost: null,
			mechanic: null,
		},
	];

	for (const item of maintenance) {
		const vehicleId = id(item.vehicle);
		if (!vehicleId) continue;
		const values = {
			vehicleId,
			type: item.type,
			description: item.description,
			completedAt: item.completedAt,
			scheduledAtDate: item.scheduledAtDate,
			scheduledAtKm: item.scheduledAtKm,
			blocksAvailability: item.blocksAvailability,
			cost: item.cost,
			currency: "XOF",
			mechanic: item.mechanic,
		};
		await db.maintenanceRecord.upsert({
			where: { id: item.id },
			create: { id: item.id, ...values },
			update: values,
		});
		count += 1;
	}

	const corolla = id("corolla");
	if (corolla) {
		const values = {
			type: FinancingType.LOAN,
			principalAmount: 12_000_000,
			monthlyPayment: 250_000,
			...fcfa(250_000),
			interestRate: 7.5,
			termMonths: 48,
			startDate: at(-200, 0),
		};
		await db.vehicleFinancing.upsert({
			where: { vehicleId: corolla },
			create: { vehicleId: corolla, ...values },
			update: values,
		});
		count += 1;
	}

	const charges = [
		{
			id: "demo-charge-assurance",
			vehicle: "tucson",
			label: "Assurance mensuelle",
			amount: 30_000,
			frequency: ChargeFrequency.MONTHLY,
			startDate: at(-150, 0),
		},
		{
			id: "demo-charge-parking",
			vehicle: "sprinter",
			label: "Parking du dépôt",
			amount: 20_000,
			frequency: ChargeFrequency.MONTHLY,
			startDate: at(-90, 0),
		},
		{
			id: "demo-charge-vignette",
			vehicle: "hilux",
			label: "Vignette annuelle",
			amount: 50_000,
			frequency: ChargeFrequency.ONE_TIME,
			startDate: at(-60, 0),
		},
	];

	for (const charge of charges) {
		const vehicleId = id(charge.vehicle);
		if (!vehicleId) continue;
		const values = {
			vehicleId,
			label: charge.label,
			amount: charge.amount,
			...fcfa(charge.amount),
			frequency: charge.frequency,
			startDate: charge.startDate,
		};
		await db.vehicleCharge.upsert({
			where: { id: charge.id },
			create: { id: charge.id, ...values },
			update: values,
		});
		count += 1;
	}

	return count;
}

const NOTES: Record<string, string> = {
	depart: "La cliente passe au comptoir avec son permis original.",
	retour: "Le client a prévenu qu’il ramène le véhicule par Ouakam.",
	retard: "Appelée hier soir, pas de réponse. Rappeler ce matin.",
	"en-cours": "Location pour un mariage à Thiès, retour par la VDN.",
};

async function seedNotes(contracts: SeededContract[]): Promise<number> {
	const noted = contracts.filter((c) => NOTES[c.key]);

	await db.activity.deleteMany({
		where: {
			rentalContractId: { in: noted.map((c) => c.id) },
			type: ActivityType.NOTE,
		},
	});

	await db.activity.createMany({
		data: noted.map((c) => ({
			type: ActivityType.NOTE,
			body: NOTES[c.key] ?? null,
			rentalContractId: c.id,
			vehicleId: c.vehicleId,
			contactId: c.contactId,
			createdById: c.ownerId,
			createdAt: c.key === "retard" ? at(-1, 21) : c.createdAt,
		})),
	});

	return noted.length;
}

async function seed(agencyId: string) {
	await db.appSetting.upsert({
		where: { id: settingsId() },
		create: { id: settingsId(), reportingCurrency: "XOF" },
		update: { reportingCurrency: "XOF" },
		select: { id: true },
	});

	const staff = await seedStaff(agencyId);
	const clients = await seedClients();
	const vehicles = await seedVehicles();
	const contracts = await seedContracts(vehicles, clients, staff);
	const payments = await seedPayments(contracts);
	const inspections = await seedInspections(contracts);
	const upkeep = await seedFleetUpkeep(vehicles, contracts, staff);
	const notes = await seedNotes(contracts);

	console.log(
		`Démo prête : ${clients.size} clients, ${vehicles.size} véhicules, ` +
			`${contracts.length} contrats, ${payments} paiements, ` +
			`${inspections} états des lieux, ${upkeep} entretiens et charges, ${notes} notes.`,
	);
}

async function main() {
	if (process.env.NODE_ENV === "production") {
		throw new Error("La démo ne se crée pas avec NODE_ENV=production.");
	}

	const agencyId = await resolveDemoAgency();
	await runInTenant(agencyId, () => seed(agencyId));
	console.log(
		`Agence « ${DEMO_NAME} » : /${DEMO_SLUG}, page publique /a/${DEMO_SLUG}.`,
	);
}

main()
	.catch((error) => {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await db.$disconnect();
	});
