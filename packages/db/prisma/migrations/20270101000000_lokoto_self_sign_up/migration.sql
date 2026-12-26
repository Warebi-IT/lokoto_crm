CREATE TYPE "OrganizationVerificationStatus" AS ENUM ('NON_DEMANDEE', 'EN_ATTENTE', 'VALIDEE', 'SUSPENDUE');

ALTER TYPE "AuditAction" ADD VALUE 'ORGANIZATION_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'INVITATION_SENT';
ALTER TYPE "AuditAction" ADD VALUE 'INVITATION_RESENT';
ALTER TYPE "AuditAction" ADD VALUE 'INVITATION_CANCELLED';
ALTER TYPE "AuditAction" ADD VALUE 'INVITATION_ACCEPTED';
ALTER TYPE "AuditAction" ADD VALUE 'MEMBER_REMOVED';
ALTER TYPE "AuditAction" ADD VALUE 'VERIFICATION_STATUS_CHANGED';

ALTER TABLE "organization"
  ADD COLUMN "verificationStatus" "OrganizationVerificationStatus" NOT NULL DEFAULT 'NON_DEMANDEE',
  ADD COLUMN "verificationReason" TEXT,
  ADD COLUMN "termsAcceptedAt" TIMESTAMP(3),
  ADD COLUMN "termsVersion" TEXT,
  ADD COLUMN "termsAcceptedById" TEXT;

UPDATE "organization"
SET "verificationStatus" = 'VALIDEE'
WHERE "publicPageEnabled" = true OR "marketplaceVisible" = true;

