CREATE TYPE "AuditAction" AS ENUM ('RATE_CHANGED', 'BOOKING_CANCELLED', 'RECORD_DELETED', 'RECORD_RESTORED', 'DEPOSIT_RETAINED', 'DEPOSIT_WAIVED', 'DISPUTE_CLOSED', 'LATE_FEE_DECIDED', 'INVOICE_CREDITED', 'SUSPENSION_LIFTED', 'ROLE_CHANGED', 'CLIENT_ANONYMIZED', 'IDENTITY_REVEALED');

CREATE TABLE "auditLog" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "actorUserId" TEXT,
    "actorName" TEXT,
    "action" "AuditAction" NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "entityLabel" TEXT,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "auditLog_organizationId_createdAt_idx" ON "auditLog"("organizationId", "createdAt");

CREATE INDEX "auditLog_organizationId_action_idx" ON "auditLog"("organizationId", "action");

CREATE INDEX "auditLog_entityType_entityId_idx" ON "auditLog"("entityType", "entityId");

ALTER TABLE "auditLog" ADD CONSTRAINT "auditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE FUNCTION "auditLog_append_only"() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM "organization" WHERE "id" = OLD."organizationId") THEN
        RETURN OLD;
    END IF;
    RAISE EXCEPTION 'auditLog rows cannot be changed or deleted';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "auditLog_append_only"
BEFORE UPDATE OR DELETE ON "auditLog"
FOR EACH ROW EXECUTE FUNCTION "auditLog_append_only"();

CREATE FUNCTION "auditLog_no_truncate"() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'auditLog cannot be truncated';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "auditLog_no_truncate"
BEFORE TRUNCATE ON "auditLog"
FOR EACH STATEMENT EXECUTE FUNCTION "auditLog_no_truncate"();
