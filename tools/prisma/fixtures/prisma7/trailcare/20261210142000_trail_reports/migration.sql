-- CreateTable
CREATE TABLE "TrailReport" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "condition" TEXT NOT NULL,
    "performedAt" DATETIME NOT NULL,
    "comment" TEXT,
    "performedBy" TEXT,
    "createdBySessionId" TEXT,
    "trailId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TrailReport_trailId_fkey" FOREIGN KEY ("trailId") REFERENCES "Trail" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- AlterTable
ALTER TABLE "CareEntry" ADD COLUMN "reportId" INTEGER REFERENCES "TrailReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "TrailReport_trailId_createdAt_idx" ON "TrailReport"("trailId", "createdAt");

-- CreateIndex
CREATE INDEX "CareEntry_reportId_idx" ON "CareEntry"("reportId");