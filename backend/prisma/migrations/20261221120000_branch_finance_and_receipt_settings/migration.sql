ALTER TABLE "JournalEntry" ADD COLUMN "branchId" TEXT;

CREATE INDEX "JournalEntry_branchId_postingDate_status_idx"
ON "JournalEntry"("branchId", "postingDate", "status");

ALTER TABLE "JournalEntry"
ADD CONSTRAINT "JournalEntry_branchId_fkey"
FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "BranchPrintSettings" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "receiptPrintingEnabled" BOOLEAN NOT NULL DEFAULT true,
  "automaticReceiptPrinting" BOOLEAN NOT NULL DEFAULT true,
  "receiptPrinterName" VARCHAR(180),
  "receiptFooter" VARCHAR(500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BranchPrintSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BranchPrintSettings_branchId_key"
ON "BranchPrintSettings"("branchId");

ALTER TABLE "BranchPrintSettings"
ADD CONSTRAINT "BranchPrintSettings_branchId_fkey"
FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "BranchPrintSettings" (
  "id", "branchId", "receiptPrintingEnabled", "automaticReceiptPrinting",
  "receiptPrinterName", "receiptFooter", "createdAt", "updatedAt"
)
SELECT 'bps_' || replace(b."id", '-', ''), b."id", biz."receiptPrintingEnabled",
  biz."automaticReceiptPrinting", biz."receiptPrinterName", biz."receiptFooter",
  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Branch" b
JOIN "Business" biz ON biz."id" = b."businessId";
