#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/9b6a3d8e58e129f761885bbd9d0fbb846e7171c697e72edca5277457cd95d6a2/contract';
import endContract from '../../snapshots/9b6a3d8e58e129f761885bbd9d0fbb846e7171c697e72edca5277457cd95d6a2/contract.json' with { type: 'json' };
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
        table: 'energy_auth_state',
        columns: [
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('recoveryCodeHash', 'TEXT', {
            notNull: true,
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('userHandle', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        table: 'energy_passkeys',
        columns: [
          col('backedUp', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('counter', 'INTEGER', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('credentialId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('deviceType', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('lastUsedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('publicKey', 'BLOB', { notNull: true, codecRef: { codecId: 'sqlite/blob@1' } }),
          col('transports', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['credentialId'])],
      }),
      this.createTable({
        table: 'energy_sessions',
        columns: [
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('expiresAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('tokenHash', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['tokenHash'])],
      }),
      this.createTable({
        table: 'gas_billing_periods',
        columns: [
          col('consumptionKwh', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('lastChangeId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('note', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('periodEnd', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('periodStart', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('version', 'INTEGER', {
            notNull: true,
            default: lit('1'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        table: 'meter_readings',
        columns: [
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('lastChangeId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('meterId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('note', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('readingDate', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('readingValue', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('version', 'INTEGER', {
            notNull: true,
            default: lit('1'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['meterId', 'readingDate']),
          foreignKey(['meterId'], 'meters', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'meters',
        columns: [
          col('archivedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('energyType', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('label', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('lastChangeId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('unit', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('version', 'INTEGER', {
            notNull: true,
            default: lit('1'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        table: 'energy_sessions',
        index: 'energy_sessions_expiresAt_idx_6b6b8c10',
        columns: ['expiresAt'],
      }),
      this.createIndex({
        table: 'gas_billing_periods',
        index: 'gas_billing_periods_periodStart_periodEnd_idx_2d6c2217',
        columns: ['periodStart', 'periodEnd'],
      }),
      this.createIndex({
        table: 'meter_readings',
        index: 'meter_readings_meterId_idx_4696ceb0',
        columns: ['meterId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
