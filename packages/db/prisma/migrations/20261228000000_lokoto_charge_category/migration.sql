CREATE TYPE "ChargeCategory" AS ENUM ('INSURANCE', 'TAX', 'OTHER');

ALTER TABLE "vehicleCharge" ADD COLUMN "category" "ChargeCategory" NOT NULL DEFAULT 'OTHER';
