CREATE TYPE "InvoiceKind" AS ENUM ('INVOICE', 'CREDIT_NOTE');

CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'CANCELLED');

CREATE TYPE "InvoiceLineKind" AS ENUM ('RENTAL', 'DRIVER', 'DELIVERY', 'MILEAGE', 'PENALTY', 'DAMAGE');

CREATE TYPE "PenaltyStatus" AS ENUM ('PENDING', 'APPROVED', 'WAIVED');

ALTER TABLE "organization" ADD COLUMN     "ninea" TEXT,
ADD COLUMN     "rccm" TEXT,
ADD COLUMN     "vatRate" DECIMAL(5,2) NOT NULL DEFAULT 18;

ALTER TABLE "rentalContract" ADD COLUMN     "lateFeeStatus" "PenaltyStatus",
ADD COLUMN     "lateFeeWaivedReason" TEXT,
ADD COLUMN     "signatureData" TEXT,
ADD COLUMN     "signedTerms" JSONB;

CREATE TABLE "invoice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "kind" "InvoiceKind" NOT NULL DEFAULT 'INVOICE',
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "rentalContractId" TEXT NOT NULL,
    "year" INTEGER,
    "sequence" INTEGER,
    "number" TEXT,
    "issuedAt" TIMESTAMP(3),
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "vatRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "vatAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "parties" JSONB,
    "creditedId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledReason" TEXT,
    "pdfUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "invoiceLine" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "invoiceId" TEXT NOT NULL,
    "kind" "InvoiceLineKind" NOT NULL,
    "label" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "invoiceLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "invoiceSequence" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL DEFAULT '',
    "kind" "InvoiceKind" NOT NULL,
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "invoiceSequence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "invoice_creditedId_key" ON "invoice"("creditedId");

CREATE INDEX "invoice_rentalContractId_idx" ON "invoice"("rentalContractId");

CREATE INDEX "invoice_status_idx" ON "invoice"("status");

CREATE INDEX "invoice_issuedAt_idx" ON "invoice"("issuedAt");

CREATE INDEX "invoice_organizationId_idx" ON "invoice"("organizationId");

CREATE UNIQUE INDEX "invoice_organizationId_number_key" ON "invoice"("organizationId", "number");

CREATE INDEX "invoiceLine_invoiceId_idx" ON "invoiceLine"("invoiceId");

CREATE INDEX "invoiceLine_organizationId_idx" ON "invoiceLine"("organizationId");

CREATE UNIQUE INDEX "invoiceSequence_organizationId_kind_year_key" ON "invoiceSequence"("organizationId", "kind", "year");

ALTER TABLE "invoice" ADD CONSTRAINT "invoice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "invoice" ADD CONSTRAINT "invoice_rentalContractId_fkey" FOREIGN KEY ("rentalContractId") REFERENCES "rentalContract"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "invoice" ADD CONSTRAINT "invoice_creditedId_fkey" FOREIGN KEY ("creditedId") REFERENCES "invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "invoiceLine" ADD CONSTRAINT "invoiceLine_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "invoiceLine" ADD CONSTRAINT "invoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "invoiceSequence" ADD CONSTRAINT "invoiceSequence_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;


UPDATE "rentalContract" SET "lateFeeStatus" = 'PENDING' WHERE "lateFee" > 0;
