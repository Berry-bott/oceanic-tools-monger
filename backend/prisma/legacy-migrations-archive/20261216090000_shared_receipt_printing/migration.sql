CREATE TYPE "PrintJobStatus" AS ENUM ('QUEUED', 'SUBMITTED', 'COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN');
CREATE TYPE "PrintJobType" AS ENUM ('SALE_RECEIPT', 'REPRINT', 'TEST_RECEIPT');

ALTER TABLE "Business"
  ADD COLUMN "receiptPrintingEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "automaticReceiptPrinting" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "receiptPrinterName" VARCHAR(180),
  ADD COLUMN "receiptFooter" VARCHAR(500);

CREATE TABLE "PrintJob" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "saleId" TEXT,
  "cashierId" TEXT NOT NULL,
  "deviceId" VARCHAR(120) NOT NULL,
  "printerName" VARCHAR(180) NOT NULL,
  "jobType" "PrintJobType" NOT NULL,
  "status" "PrintJobStatus" NOT NULL DEFAULT 'QUEUED',
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" VARCHAR(1000),
  "reprintReason" VARCHAR(500),
  "idempotencyKey" VARCHAR(120),
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "submittedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "PrintJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PrintJob_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PrintJob_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PrintJob_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PrintJob_cashierId_fkey" FOREIGN KEY ("cashierId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PrintJob_businessId_idempotencyKey_key" ON "PrintJob"("businessId", "idempotencyKey");
CREATE INDEX "PrintJob_businessId_branchId_requestedAt_idx" ON "PrintJob"("businessId", "branchId", "requestedAt");
CREATE INDEX "PrintJob_saleId_requestedAt_idx" ON "PrintJob"("saleId", "requestedAt");
CREATE INDEX "PrintJob_status_requestedAt_idx" ON "PrintJob"("status", "requestedAt");
CREATE INDEX "PrintJob_deviceId_idx" ON "PrintJob"("deviceId");
