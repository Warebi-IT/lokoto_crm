-- CreateEnum
CREATE TYPE "HandoverPlace" AS ENUM ('AGENCY', 'AIRPORT', 'ADDRESS');

-- AlterEnum
ALTER TYPE "MaintenanceType" ADD VALUE 'ACCIDENT';

-- AlterEnum


ALTER TYPE "RentalContractStatus" ADD VALUE 'LATE';
ALTER TYPE "RentalContractStatus" ADD VALUE 'RETURN_CHECK';
ALTER TYPE "RentalContractStatus" ADD VALUE 'DISPUTE';

-- AlterTable
ALTER TABLE "organization" ADD COLUMN     "addressDeliveryFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "airportDeliveryFee" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "rentalContract" ADD COLUMN     "damageAmount" DECIMAL(14,2),
ADD COLUMN     "deliveryAddress" TEXT,
ADD COLUMN     "deliveryFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "depositRetainedAmount" DECIMAL(14,2),
ADD COLUMN     "depositWaivedReason" TEXT,
ADD COLUMN     "driverDailySupplement" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "flightNumber" TEXT,
ADD COLUMN     "lateDays" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lateFee" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "pickupPlace" "HandoverPlace" NOT NULL DEFAULT 'AGENCY',
ADD COLUMN     "returnPlace" "HandoverPlace" NOT NULL DEFAULT 'AGENCY',
ADD COLUMN     "withDriver" BOOLEAN NOT NULL DEFAULT false;

