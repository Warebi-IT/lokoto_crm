-- CreateEnum
CREATE TYPE "IdentityDocumentType" AS ENUM ('NATIONAL_ID', 'PASSPORT');

-- CreateEnum
CREATE TYPE "ClientVerification" AS ENUM ('UNVERIFIED', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ClientStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "CancellationCode" AS ENUM ('NO_SHOW', 'CLIENT', 'AGENCY', 'OTHER');

-- AlterTable
ALTER TABLE "contact" ADD COLUMN     "clientAccountId" TEXT,
ADD COLUMN     "identityDocumentNumber" TEXT,
ADD COLUMN     "identityDocumentType" "IdentityDocumentType",
ADD COLUMN     "licenseExpiresAt" TIMESTAMP(3),
ADD COLUMN     "licenseNumber" TEXT,
ADD COLUMN     "noShowCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "phoneNormalized" TEXT,
ADD COLUMN     "status" "ClientStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "suspensionReason" TEXT,
ADD COLUMN     "verification" "ClientVerification" NOT NULL DEFAULT 'UNVERIFIED',
ADD COLUMN     "verificationNote" TEXT;

-- AlterTable
ALTER TABLE "rentalContract" ADD COLUMN     "cancellationCode" "CancellationCode";

-- CreateTable
CREATE TABLE "clientAccount" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clientAccount_pkey" PRIMARY KEY ("id")
);

UPDATE "contact" AS c
SET "phoneNormalized" = ranked.normalized
FROM (
    SELECT id, normalized,
           row_number() OVER (
               PARTITION BY "organizationId", normalized
               ORDER BY "createdAt", id
           ) AS position
    FROM (
        SELECT id, "organizationId", "createdAt",
               CASE
                   WHEN length(digits) - (CASE WHEN NOT plus AND digits LIKE '00%' THEN 2 ELSE 0 END) < 6 THEN NULL
                   WHEN plus THEN '+' || digits
                   WHEN digits LIKE '00%' THEN '+' || substr(digits, 3)
                   WHEN digits ~ '^[37][0-9]{8}$' THEN '+221' || digits
                   WHEN digits ~ '^221[37][0-9]{8}$' THEN '+' || digits
                   ELSE digits
               END AS normalized
        FROM (
            SELECT id, "organizationId", "createdAt",
                   regexp_replace(phone, '[^0-9]', '', 'g') AS digits,
                   btrim(phone) LIKE '+%' AS plus
            FROM "contact"
            WHERE phone IS NOT NULL
        ) AS parsed
    ) AS cleaned
    WHERE normalized IS NOT NULL
) AS ranked
WHERE c.id = ranked.id AND ranked.position = 1;

-- CreateIndex
CREATE INDEX "contact_clientAccountId_idx" ON "contact"("clientAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "contact_organizationId_phoneNormalized_key" ON "contact"("organizationId", "phoneNormalized");

-- CreateIndex
CREATE UNIQUE INDEX "contact_organizationId_clientAccountId_key" ON "contact"("organizationId", "clientAccountId");

-- AddForeignKey
ALTER TABLE "contact" ADD CONSTRAINT "contact_clientAccountId_fkey" FOREIGN KEY ("clientAccountId") REFERENCES "clientAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
