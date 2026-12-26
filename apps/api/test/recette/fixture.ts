import { db } from "@crm/db";
import { normalizePhone } from "@crm/db/phone";
import { runInTenant, runUnscoped } from "@crm/db/tenant";
import type { HttpException } from "@nestjs/common";
import { AgentQueueService } from "../../src/agent/agent-queue.service";
import type { AgentTriggerService } from "../../src/agent/agent-trigger.service";
import { AuditService } from "../../src/audit/audit.service";
import { ContactsService } from "../../src/contacts/contacts.service";
import { ActivityStampService } from "../../src/crm/activity-stamp.service";
import { ConversionService } from "../../src/currency/conversion.service";
import { KpiService } from "../../src/dashboard/kpi.service";
import { FieldsService } from "../../src/fields/fields.service";
import { InspectionsService } from "../../src/inspections/inspections.service";
import { InvoicesService } from "../../src/invoices/invoices.service";
import { NotificationService } from "../../src/notifications/notification.service";
import { PaymentsService } from "../../src/payments/payments.service";
import { runAsRole } from "../../src/permissions/actor";
import { PublicCatalogueService } from "../../src/public-booking/public-catalogue.service";
import { ContractDocumentService } from "../../src/rental-contracts/contract-document.service";
import { RentalContractsService } from "../../src/rental-contracts/rental-contracts.service";
import { RentalLateService } from "../../src/rental-contracts/rental-late.service";
import { TrashService } from "../../src/trash/trash.service";
import { VehicleCategoriesService } from "../../src/vehicle-categories/vehicle-categories.service";
import { VehicleImagesService } from "../../src/vehicles/vehicle-images.service";
import { VehiclesService } from "../../src/vehicles/vehicles.service";
import { rejectionOf } from "../rejection";

export const DAY = 24 * 60 * 60 * 1000;
export const HOUR = 60 * 60 * 1000;

export const day = (offset: number) =>
	new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

export const ruleOf = async (promise: Promise<unknown>) =>
	((await rejectionOf(promise)) as { ruleCode?: string }).ruleCode;

export const statusOf = async (promise: Promise<unknown>) =>
	((await rejectionOf(promise)) as HttpException).getStatus();

const agent = new Proxy(
	{},
	{ get: () => async () => undefined },
) as unknown as AgentTriggerService;

export function recette(name: string) {
	const suffix = `${process.env.TEST_RUN_ID ?? "recette"}-${name}`;
	const orgA = `${suffix}-a`;
	const orgB = `${suffix}-b`;
	const managerA = `${suffix}-manager-a`;
	const employeeA = `${suffix}-employee-a`;
	const managerB = `${suffix}-manager-b`;
	const employeeB = `${suffix}-employee-b`;
	const users = [managerA, employeeA, managerB, employeeB];

	const stamp = new ActivityStampService(db);
	const conversion = new ConversionService(db);
	const fields = new FieldsService(db, agent);
	const contracts = new RentalContractsService(db, stamp, conversion, fields);
	const services = {
		contracts,
		late: new RentalLateService(db),
		payments: new PaymentsService(db, conversion),
		invoices: new InvoicesService(db),
		documents: new ContractDocumentService(db),
		inspections: new InspectionsService(db, contracts),
		contacts: new ContactsService(
			db,
			agent,
			new AgentQueueService(db),
			stamp,
			fields,
		),
		vehicles: new VehiclesService(
			db,
			stamp,
			conversion,
			fields,
			new VehicleImagesService(db),
		),
		categories: new VehicleCategoriesService(db),
		kpi: new KpiService(db, conversion),
		catalogue: new PublicCatalogueService(
			db,
			conversion,
			new NotificationService(db),
		),
		audit: new AuditService(db),
		trash: new TrashService(db),
	};

	const as =
		(organizationId: string, role: string, userId: string) =>
		<T>(fn: () => Promise<T>) =>
			runInTenant(organizationId, () =>
				runAsRole(role, fn, { userId, name: userId }),
			);

	const actors = {
		asManagerA: as(orgA, "owner", managerA),
		asEmployeeA: as(orgA, "member", employeeA),
		asManagerB: as(orgB, "owner", managerB),
		asEmployeeB: as(orgB, "member", employeeB),
	};

	let serial = 0;
	let address = 0;

	const renter = async (data: Record<string, unknown> = {}) => {
		serial += 1;
		const phone = `+22177${String(serial).padStart(3, "0")}${String(Date.now() % 10000).padStart(4, "0")}`;
		const created = await actors.asManagerA(() =>
			db.contact.create({
				data: {
					firstName: `Recette${serial}`,
					phone,
					phoneNormalized: normalizePhone(phone),
					verification: "VERIFIED",
					licenseNumber: `SN-${suffix}-${serial}`,
					licenseExpiresAt: new Date(day(400)),
					...data,
				},
				select: { id: true, phone: true },
			}),
		);
		return created;
	};

	const category = async (data: Record<string, unknown> = {}) =>
		(
			await actors.asManagerA(() =>
				db.vehicleCategory.create({
					data: {
						name: `Berline ${suffix} ${++serial}`,
						dailyRate: 30000,
						driverDailySupplement: 10000,
						...data,
					},
					select: { id: true },
				}),
			)
		).id;

	const car = async (data: Record<string, unknown> = {}, org = orgA) => {
		serial += 1;
		const created = await runInTenant(org, () =>
			db.vehicle.create({
				data: {
					type: "CAR",
					fuelType: "GASOLINE",
					seats: 5,
					make: "Recette",
					model: `Berline ${serial}`,
					plateNumber: `REC-${suffix}-${serial}`,
					currency: "XOF",
					dailyRate: 30000,
					insuranceExpiresAt: new Date(day(500)),
					...data,
				},
				select: { id: true },
			}),
		);
		return created.id;
	};

	type CreateInput = Parameters<typeof contracts.create>[0];

	const book = async (overrides: Partial<CreateInput> = {}) => {
		const vehicleId = overrides.vehicleId ?? (await car());
		const contactId = overrides.contactId ?? (await renter()).id;
		const created = await actors.asEmployeeA(() =>
			contracts.create(
				{
					ownerId: managerA,
					startDate: day(0),
					endDate: day(3),
					returnTime: "18:00",
					pricePerDayCents: 3_000_000,
					currency: "XOF",
					depositAmountCents: 0,
					confirmed: true,
					...overrides,
					vehicleId,
					contactId,
				},
				employeeA,
			),
		);
		return { id: created.id, vehicleId, contactId };
	};

	const depart = (id: string) =>
		actors.asEmployeeA(() =>
			contracts.recordPickup(
				{ id, mileageAtPickup: 1000, fuelLevelAtPickup: "FULL" },
				employeeA,
			),
		);

	const giveBack = (
		id: string,
		extra: Partial<Parameters<typeof contracts.recordReturn>[0]> = {},
	) =>
		actors.asEmployeeA(() =>
			contracts.recordReturn(
				{ id, mileageAtReturn: 1250, fuelLevelAtReturn: "FULL", ...extra },
				employeeA,
			),
		);

	const pay = (
		rentalContractId: string,
		type: "DEPOSIT" | "RENTAL_FEE",
		amountCents: number,
	) =>
		actors.asEmployeeA(() =>
			services.payments.create(
				{ rentalContractId, type, amountCents, method: "CASH" },
				employeeA,
			),
		);

	const issue = async (contractId: string) => {
		const state = await actors.asEmployeeA(() =>
			services.invoices.forContract(contractId),
		);
		const draft = state.invoices.find((row) => row.status === "DRAFT");
		if (!draft) throw new Error("no draft invoice");
		const { number } = await actors.asEmployeeA(() =>
			services.invoices.issue(draft.id, employeeA),
		);
		return { id: draft.id, number };
	};

	const request = (
		vehicleId: string,
		overrides: Record<string, unknown> = {},
	) => {
		address += 1;
		return services.catalogue.request(
			{ agencyIds: [orgA], marketplace: false },
			orgA,
			{
				slug: orgA,
				vehicleId,
				from: day(10),
				to: day(13),
				firstName: "Awa",
				lastName: "Diop",
				phone: `+22176${String(address).padStart(3, "0")}${String(Date.now() % 10000).padStart(4, "0")}`,
				consent: true,
				withDriver: false,
				pickupPlace: "AGENCY",
				returnPlace: "AGENCY",
				...overrides,
			} as Parameters<typeof services.catalogue.request>[2],
			`10.${name.length}.${Math.floor(address / 250)}.${address % 250}`,
		);
	};

	const clear = async () => {
		const where = { organizationId: { in: [orgA, orgB] } };
		await runUnscoped(async () => {
			await db.invoice.deleteMany({ where });
			await db.invoiceSequence.deleteMany({ where });
			await db.payment.deleteMany({ where });
			await db.vehicleInspection.deleteMany({ where });
			await db.maintenanceRecord.deleteMany({ where });
			await db.rentalContract.deleteMany({ where });
			await db.activity.deleteMany({ where });
			await db.vehicle.deleteMany({ where });
			await db.vehicleCategory.deleteMany({ where });
			await db.contact.deleteMany({ where });
		});
		await db.member.deleteMany({ where: { userId: { in: users } } });
		await db.organization.deleteMany({ where: { id: { in: [orgA, orgB] } } });
		await db.user.deleteMany({ where: { id: { in: users } } });
		await db.rateLimit.deleteMany({
			where: { key: { startsWith: "booking:" } },
		});
	};

	const setup = async () => {
		await clear();
		for (const id of [orgA, orgB]) {
			await db.organization.create({
				data: {
					id,
					name: id,
					slug: id,
					createdAt: new Date(),
					airportDeliveryFee: 5000,
					publicPageEnabled: true,
					verificationStatus: "VALIDEE",
				},
			});
		}
		for (const [userId, organizationId, role] of [
			[managerA, orgA, "owner"],
			[employeeA, orgA, "member"],
			[managerB, orgB, "owner"],
			[employeeB, orgB, "member"],
		] as const) {
			await db.user.create({
				data: { id: userId, name: userId, email: `${userId}@example.test` },
			});
			await db.member.create({
				data: {
					id: `${userId}-member`,
					organizationId,
					userId,
					role,
					createdAt: new Date(),
				},
			});
		}
	};

	return {
		suffix,
		orgA,
		orgB,
		managerA,
		employeeA,
		managerB,
		employeeB,
		...services,
		...actors,
		renter,
		category,
		car,
		book,
		depart,
		giveBack,
		pay,
		issue,
		request,
		setup,
		clear,
	};
}
