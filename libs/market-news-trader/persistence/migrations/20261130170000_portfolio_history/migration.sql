CREATE TABLE "PaperPortfolioSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "portfolioId" TEXT NOT NULL,
    "capturedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cash" DECIMAL NOT NULL,
    "totalValue" DECIMAL NOT NULL,
    CONSTRAINT "PaperPortfolioSnapshot_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "PaperPortfolio" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "PaperPortfolioSnapshot_portfolioId_capturedAt_idx" ON "PaperPortfolioSnapshot"("portfolioId", "capturedAt");

CREATE TABLE "PaperPositionSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "snapshotId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "quantity" DECIMAL NOT NULL,
    "marketValue" DECIMAL NOT NULL,
    "profitLoss" DECIMAL NOT NULL,
    CONSTRAINT "PaperPositionSnapshot_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "PaperPortfolioSnapshot" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PaperPositionSnapshot_snapshotId_symbol_key" ON "PaperPositionSnapshot"("snapshotId", "symbol");
CREATE INDEX "PaperPositionSnapshot_symbol_idx" ON "PaperPositionSnapshot"("symbol");