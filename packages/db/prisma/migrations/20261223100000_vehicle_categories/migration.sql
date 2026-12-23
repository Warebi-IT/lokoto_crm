ALTER TABLE "vehicle" ADD COLUMN     "categoryId" TEXT,
ADD COLUMN     "roadTaxExpiresAt" TIMESTAMP(3),
ADD COLUMN     "technicalInspectionExpiresAt" TIMESTAMP(3);

CREATE TABLE "vehicleCategory" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "name" VARCHAR(60) NOT NULL,
    "description" TEXT,
    "dailyRate" DECIMAL(14,2) NOT NULL,
    "depositAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "driverDailySupplement" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "mileageIncludedPerDay" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicleCategory_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "vehicleCategory_organizationId_name_key" ON "vehicleCategory"("organizationId", "name");

CREATE INDEX "vehicle_categoryId_idx" ON "vehicle"("categoryId");

ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "vehicleCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "vehicleCategory" ADD CONSTRAINT "vehicleCategory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

