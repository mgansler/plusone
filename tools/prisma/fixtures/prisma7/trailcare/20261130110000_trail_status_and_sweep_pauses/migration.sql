-- CreateTable
CREATE TABLE "SweepPause" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME
);

-- CreateIndex
CREATE INDEX "SweepPause_startedAt_idx" ON "SweepPause"("startedAt");