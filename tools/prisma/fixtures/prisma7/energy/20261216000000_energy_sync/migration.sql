CREATE TABLE "meters" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT NOT NULL,
    "energyType" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "archivedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "lastChangeId" TEXT
);

CREATE TABLE "meter_readings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "meterId" TEXT NOT NULL,
    "readingDate" TEXT NOT NULL,
    "readingValue" REAL NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "lastChangeId" TEXT,
    CONSTRAINT "meter_readings_meterId_fkey" FOREIGN KEY ("meterId") REFERENCES "meters" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "gas_billing_periods" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "periodStart" TEXT NOT NULL,
    "periodEnd" TEXT NOT NULL,
    "consumptionKwh" REAL NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "lastChangeId" TEXT
);

CREATE UNIQUE INDEX "meter_readings_meterId_readingDate_key" ON "meter_readings"("meterId", "readingDate");
CREATE INDEX "meter_readings_meterId_readingDate_idx" ON "meter_readings"("meterId", "readingDate");
CREATE INDEX "gas_billing_periods_periodStart_periodEnd_idx" ON "gas_billing_periods"("periodStart", "periodEnd");