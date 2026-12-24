CREATE TYPE "PrintStationStatus" AS ENUM ('PENDING', 'ACTIVE', 'DISABLED');
CREATE TYPE "PrinterConnectionType" AS ENUM ('WINDOWS_SHARED');

CREATE TABLE "Printer" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "connectionType" "PrinterConnectionType" NOT NULL DEFAULT 'WINDOWS_SHARED',
    "sharedPath" VARCHAR(240),
    "paperWidth" INTEGER NOT NULL DEFAULT 58,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Printer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrintStation" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "printerId" TEXT NOT NULL,
    "registeredById" TEXT NOT NULL,
    "deviceId" VARCHAR(120) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "credentialHash" VARCHAR(64) NOT NULL,
    "status" "PrintStationStatus" NOT NULL DEFAULT 'PENDING',
    "lastSeenAt" TIMESTAMP(3),
    "lastQzConnected" BOOLEAN NOT NULL DEFAULT false,
    "lastPrinterFound" BOOLEAN NOT NULL DEFAULT false,
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PrintStation_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "PrintJob" ADD COLUMN "printerId" TEXT;
ALTER TABLE "PrintJob" ADD COLUMN "stationId" TEXT;

CREATE UNIQUE INDEX "Printer_businessId_branchId_name_key" ON "Printer"("businessId", "branchId", "name");
CREATE INDEX "Printer_businessId_branchId_isActive_idx" ON "Printer"("businessId", "branchId", "isActive");
CREATE UNIQUE INDEX "PrintStation_credentialHash_key" ON "PrintStation"("credentialHash");
CREATE UNIQUE INDEX "PrintStation_businessId_deviceId_key" ON "PrintStation"("businessId", "deviceId");
CREATE INDEX "PrintStation_businessId_branchId_status_idx" ON "PrintStation"("businessId", "branchId", "status");
CREATE INDEX "PrintStation_lastSeenAt_idx" ON "PrintStation"("lastSeenAt");
CREATE INDEX "PrintJob_stationId_requestedAt_idx" ON "PrintJob"("stationId", "requestedAt");

ALTER TABLE "Printer" ADD CONSTRAINT "Printer_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Printer" ADD CONSTRAINT "Printer_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrintStation" ADD CONSTRAINT "PrintStation_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrintStation" ADD CONSTRAINT "PrintStation_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrintStation" ADD CONSTRAINT "PrintStation_printerId_fkey" FOREIGN KEY ("printerId") REFERENCES "Printer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrintStation" ADD CONSTRAINT "PrintStation_registeredById_fkey" FOREIGN KEY ("registeredById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_printerId_fkey" FOREIGN KEY ("printerId") REFERENCES "Printer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "PrintStation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
