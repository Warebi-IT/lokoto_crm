ALTER TABLE "contactDocument" ALTER COLUMN "url" DROP NOT NULL;
ALTER TABLE "contactDocument" ADD COLUMN "storagePath" TEXT;

ALTER TABLE "incidentDocument" ALTER COLUMN "url" DROP NOT NULL;
ALTER TABLE "incidentDocument" ADD COLUMN "storagePath" TEXT;

ALTER TABLE "invoice" ADD COLUMN "pdfPath" TEXT;

ALTER TABLE "rentalContract" ADD COLUMN "contractDocumentPath" TEXT;
