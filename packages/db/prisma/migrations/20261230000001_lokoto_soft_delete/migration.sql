ALTER TABLE "contact" ADD COLUMN "anonymizedAt" TIMESTAMP(3),
ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "vehicle" ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "rentalContract" ADD COLUMN "consentAt" TIMESTAMP(3),
ADD COLUMN "deletedAt" TIMESTAMP(3);
