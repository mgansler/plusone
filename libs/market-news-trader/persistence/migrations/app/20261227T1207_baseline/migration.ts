#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/cff13ff08609aa6fda1d78c157187ee13c79cd9c92ecd317f02a41c4677d8cd6/contract';
import endContract from '../../snapshots/cff13ff08609aa6fda1d78c157187ee13c79cd9c92ecd317f02a41c4677d8cd6/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  foreignKey,
  lit,
  primaryKey,
  unique,
} from '@prisma/orm-sqlite/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'Analysis',
        columns: [
          col('articleId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('completedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('error', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('event', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('status', 'TEXT', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('summary', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['articleId']),
          foreignKey(['articleId'], 'Article', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'AnalysisSignal',
        columns: [
          col('analysisId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('confidence', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('eventGroupId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('rationale', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('sentiment', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('symbol', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['analysisId', 'symbol']),
          foreignKey(['analysisId'], 'Analysis', ['id'], { onDelete: 'cascade' }),
          foreignKey(['eventGroupId'], 'EventGroup', ['id'], { onDelete: 'setNull' }),
        ],
      }),
      this.createTable({
        table: 'Article',
        columns: [
          col('description', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('externalId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('feedSourceId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('fetchedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('publishedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('title', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('url', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['feedSourceId', 'externalId']),
          foreignKey(['feedSourceId'], 'FeedSource', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'EventGroup',
        columns: [
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('event', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('expiresAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('status', 'TEXT', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('symbol', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        table: 'FeedSource',
        columns: [
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('enabled', 'INTEGER', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('feedUrl', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('lastFetchedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [primaryKey(['id']), unique(['feedUrl'])],
      }),
      this.createTable({
        table: 'MarketQuote',
        columns: [
          col('currency', 'TEXT', {
            notNull: true,
            default: lit('USD'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('fetchedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('price', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/decimal@1' } }),
          col('source', 'TEXT', {
            notNull: true,
            default: lit('finnhub'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('symbol', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['symbol'])],
      }),
      this.createTable({
        table: 'PaperPortfolio',
        columns: [
          col('cash', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/decimal@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('currency', 'TEXT', {
            notNull: true,
            default: lit('USD'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('id', 'TEXT', {
            notNull: true,
            default: lit('paper'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('initialBalance', 'TEXT', {
            notNull: true,
            codecRef: { codecId: 'sqlite/decimal@1' },
          }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        table: 'PaperPortfolioSnapshot',
        columns: [
          col('capturedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('cash', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/decimal@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('portfolioId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('totalValue', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/decimal@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          foreignKey(['portfolioId'], 'PaperPortfolio', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'PaperPosition',
        columns: [
          col('averagePrice', 'TEXT', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'sqlite/decimal@1' },
          }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('portfolioId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('quantity', 'TEXT', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'sqlite/decimal@1' },
          }),
          col('symbol', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['portfolioId', 'symbol']),
          foreignKey(['portfolioId'], 'PaperPortfolio', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'PaperPositionSnapshot',
        columns: [
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('marketValue', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/decimal@1' } }),
          col('profitLoss', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/decimal@1' } }),
          col('quantity', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/decimal@1' } }),
          col('snapshotId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('symbol', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['snapshotId', 'symbol']),
          foreignKey(['snapshotId'], 'PaperPortfolioSnapshot', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'PaperTrade',
        columns: [
          col('currency', 'TEXT', {
            notNull: true,
            default: lit('USD'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('portfolioId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('quantity', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/decimal@1' } }),
          col('recommendationId', 'TEXT', {
            notNull: true,
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('side', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('symbol', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('total', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/decimal@1' } }),
          col('tradedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('unitPrice', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/decimal@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['recommendationId']),
          foreignKey(['portfolioId'], 'PaperPortfolio', ['id'], { onDelete: 'cascade' }),
          foreignKey(['recommendationId'], 'Recommendation', ['id'], { onDelete: 'restrict' }),
        ],
      }),
      this.createTable({
        table: 'Recommendation',
        columns: [
          col('action', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('eventGroupId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('reason', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('signalId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['eventGroupId']),
          unique(['signalId']),
          foreignKey(['eventGroupId'], 'EventGroup', ['id'], { onDelete: 'restrict' }),
          foreignKey(['signalId'], 'AnalysisSignal', ['id'], { onDelete: 'restrict' }),
        ],
      }),
      this.createTable({
        table: 'WatchlistItem',
        columns: [
          col('companyName', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('enabled', 'INTEGER', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('symbol', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [primaryKey(['id']), unique(['symbol'])],
      }),
      this.createIndex({
        table: 'AnalysisSignal',
        index: 'AnalysisSignal_analysisId_idx_11b47406',
        columns: ['analysisId'],
      }),
      this.createIndex({
        table: 'AnalysisSignal',
        index: 'AnalysisSignal_eventGroupId_idx_1846dadf',
        columns: ['eventGroupId'],
      }),
      this.createIndex({
        table: 'AnalysisSignal',
        index: 'AnalysisSignal_symbol_idx_e143cfc5',
        columns: ['symbol'],
      }),
      this.createIndex({
        table: 'Article',
        index: 'Article_feedSourceId_idx_ebda7efa',
        columns: ['feedSourceId'],
      }),
      this.createIndex({
        table: 'Article',
        index: 'Article_publishedAt_idx_36121b91',
        columns: ['publishedAt'],
      }),
      this.createIndex({
        table: 'EventGroup',
        index: 'EventGroup_status_expiresAt_idx_c206f415',
        columns: ['status', 'expiresAt'],
      }),
      this.createIndex({
        table: 'EventGroup',
        index: 'EventGroup_symbol_createdAt_idx_f77e94af',
        columns: ['symbol', 'createdAt'],
      }),
      this.createIndex({
        table: 'PaperPortfolioSnapshot',
        index: 'PaperPortfolioSnapshot_portfolioId_capturedAt_idx_8ccf6b7b',
        columns: ['portfolioId', 'capturedAt'],
      }),
      this.createIndex({
        table: 'PaperPortfolioSnapshot',
        index: 'PaperPortfolioSnapshot_portfolioId_idx_f7b1148f',
        columns: ['portfolioId'],
      }),
      this.createIndex({
        table: 'PaperPosition',
        index: 'PaperPosition_portfolioId_idx_f7b1148f',
        columns: ['portfolioId'],
      }),
      this.createIndex({
        table: 'PaperPositionSnapshot',
        index: 'PaperPositionSnapshot_snapshotId_idx_e639e2e6',
        columns: ['snapshotId'],
      }),
      this.createIndex({
        table: 'PaperPositionSnapshot',
        index: 'PaperPositionSnapshot_symbol_idx_e143cfc5',
        columns: ['symbol'],
      }),
      this.createIndex({
        table: 'PaperTrade',
        index: 'PaperTrade_portfolioId_idx_f7b1148f',
        columns: ['portfolioId'],
      }),
      this.createIndex({
        table: 'PaperTrade',
        index: 'PaperTrade_symbol_tradedAt_idx_d295ffac',
        columns: ['symbol', 'tradedAt'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
