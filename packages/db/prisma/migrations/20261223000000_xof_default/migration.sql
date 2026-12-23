INSERT INTO "appSetting" ("id", "reportingCurrency", "updatedAt")
SELECT organization."id", 'USD', CURRENT_TIMESTAMP
FROM "organization" AS organization
WHERE EXISTS (SELECT 1 FROM "vehicle" WHERE "organizationId" = organization."id" AND "dailyRate" IS NOT NULL)
   OR EXISTS (SELECT 1 FROM "rentalContract" WHERE "organizationId" = organization."id")
   OR EXISTS (SELECT 1 FROM "payment" WHERE "organizationId" = organization."id")
   OR EXISTS (SELECT 1 FROM "vehicleCharge" WHERE "organizationId" = organization."id")
   OR EXISTS (SELECT 1 FROM "vehicleFinancing" WHERE "organizationId" = organization."id")
   OR EXISTS (SELECT 1 FROM "maintenanceRecord" WHERE "organizationId" = organization."id" AND "cost" IS NOT NULL)
   OR EXISTS (SELECT 1 FROM "incident" WHERE "organizationId" = organization."id" AND ("estimatedCost" IS NOT NULL OR "actualCost" IS NOT NULL))
ON CONFLICT ("id") DO UPDATE
SET "reportingCurrency" = COALESCE("appSetting"."reportingCurrency", 'USD');

ALTER TABLE "vehicle" ALTER COLUMN "currency" SET DEFAULT 'XOF';

ALTER TABLE "vehicleFinancing" ALTER COLUMN "currency" SET DEFAULT 'XOF';

ALTER TABLE "vehicleCharge" ALTER COLUMN "currency" SET DEFAULT 'XOF';

ALTER TABLE "rentalContract" ALTER COLUMN "currency" SET DEFAULT 'XOF';

ALTER TABLE "rentalContract" ALTER COLUMN "depositCurrency" SET DEFAULT 'XOF';

ALTER TABLE "payment" ALTER COLUMN "currency" SET DEFAULT 'XOF';
