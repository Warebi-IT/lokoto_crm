ALTER TABLE "organization" ADD COLUMN "publicPageEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "openingHours" TEXT;

ALTER TABLE "rentalContract" ADD COLUMN "trackingCode" TEXT;

CREATE UNIQUE INDEX "rentalContract_organizationId_trackingCode_key" ON "rentalContract"("organizationId", "trackingCode");
