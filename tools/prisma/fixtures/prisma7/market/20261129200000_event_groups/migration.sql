CREATE TABLE "EventGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "symbol" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

ALTER TABLE "AnalysisSignal" ADD COLUMN "eventGroupId" TEXT REFERENCES "EventGroup" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Recommendation" ADD COLUMN "eventGroupId" TEXT REFERENCES "EventGroup" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "AnalysisSignal_eventGroupId_idx" ON "AnalysisSignal"("eventGroupId");
CREATE INDEX "EventGroup_symbol_createdAt_idx" ON "EventGroup"("symbol", "createdAt");
CREATE INDEX "EventGroup_status_expiresAt_idx" ON "EventGroup"("status", "expiresAt");
CREATE UNIQUE INDEX "Recommendation_eventGroupId_key" ON "Recommendation"("eventGroupId");

INSERT INTO "EventGroup" ("id", "symbol", "event", "status", "expiresAt", "createdAt", "updatedAt")
SELECT 'legacy-' || Recommendation."id",
       AnalysisSignal."symbol",
       COALESCE(Analysis."event", Article."title"),
       'EXPIRED',
       Recommendation."createdAt",
       Recommendation."createdAt",
       Recommendation."createdAt"
FROM "Recommendation"
JOIN "AnalysisSignal" ON AnalysisSignal."id" = Recommendation."signalId"
JOIN "Analysis" ON Analysis."id" = AnalysisSignal."analysisId"
JOIN "Article" ON Article."id" = Analysis."articleId";

UPDATE "AnalysisSignal"
SET "eventGroupId" = 'legacy-' || (
    SELECT Recommendation."id"
    FROM "Recommendation"
    WHERE Recommendation."signalId" = AnalysisSignal."id"
)
WHERE EXISTS (
    SELECT 1
    FROM "Recommendation"
    WHERE Recommendation."signalId" = AnalysisSignal."id"
);

UPDATE "Recommendation"
SET "eventGroupId" = 'legacy-' || "id";