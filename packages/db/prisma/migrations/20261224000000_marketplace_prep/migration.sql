CREATE TYPE "MarketCategory" AS ENUM ('CITY_CAR', 'SEDAN', 'SUV', 'PICKUP', 'MINIBUS', 'UTILITY');

ALTER TYPE "RentalChannel" ADD VALUE 'MARKETPLACE';

ALTER TABLE "organization" ADD COLUMN     "address" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "district" TEXT,
ADD COLUMN     "marketplaceVisible" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "phone" TEXT;

ALTER TABLE "vehicle" ADD COLUMN     "marketCategory" "MarketCategory",
ADD COLUMN     "marketplacePublished" BOOLEAN NOT NULL DEFAULT false;
