ALTER TABLE "contactDocument" ADD COLUMN "organizationId" TEXT NOT NULL DEFAULT '';

UPDATE "contactDocument" AS d
SET "organizationId" = c."organizationId"
FROM "contact" AS c
WHERE c."id" = d."contactId";

CREATE INDEX "contactDocument_organizationId_idx" ON "contactDocument"("organizationId");

ALTER TABLE "contactDocument" ADD CONSTRAINT "contactDocument_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
