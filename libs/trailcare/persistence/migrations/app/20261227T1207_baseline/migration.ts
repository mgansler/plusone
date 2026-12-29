#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/7a30c4422e0426059ce2294b47e70e0bd0e337857a6193c7dd6b507687326ef6/contract';
import endContract from '../../snapshots/7a30c4422e0426059ce2294b47e70e0bd0e337857a6193c7dd6b507687326ef6/contract.json' with { type: 'json' };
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
        table: 'AccessPassword',
        columns: [
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('isCareTeam', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('label', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('lastUsedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('passwordHash', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
      }),
      this.createTable({
        table: 'CareEntry',
        columns: [
          col('comment', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('createdBySessionId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('performedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('performedBy', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('reportId', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('trailId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('type', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [
          foreignKey(['reportId'], 'TrailReport', ['id'], { onDelete: 'cascade' }),
          foreignKey(['trailId'], 'Trail', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'CareNeed',
        columns: [
          col('categoryId', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('description', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('doneAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('isDone', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('trailId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [
          foreignKey(['categoryId'], 'CareNeedCategory', ['id']),
          foreignKey(['trailId'], 'Trail', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'CareNeedCategory',
        columns: [
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('deletedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('description', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [unique(['name'])],
      }),
      this.createTable({
        table: 'Session',
        columns: [
          col('accessPasswordId', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('expiresAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('role', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          foreignKey(['accessPasswordId'], 'AccessPassword', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'SweepPause',
        columns: [
          col('endedAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('startedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
      }),
      this.createTable({
        table: 'SweepSettings',
        columns: [
          col('id', 'INTEGER', {
            notNull: true,
            default: lit('1'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('sweepGreenMaxDays', 'INTEGER', {
            notNull: true,
            default: lit('2'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('sweepYellowMaxDays', 'INTEGER', {
            notNull: true,
            default: lit('4'),
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        table: 'Trail',
        columns: [
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('sweepGreenMaxDays', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('sweepYellowMaxDays', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('trailAreaId', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [
          unique(['trailAreaId', 'name']),
          foreignKey(['trailAreaId'], 'TrailArea', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'TrailAlias',
        columns: [
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('trailId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
        ],
        constraints: [foreignKey(['trailId'], 'Trail', ['id'], { onDelete: 'cascade' })],
      }),
      this.createTable({
        table: 'TrailArea',
        columns: [
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [unique(['name'])],
      }),
      this.createTable({
        table: 'TrailReport',
        columns: [
          col('comment', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('condition', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('createdBySessionId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('performedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('performedBy', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('trailId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
        ],
        constraints: [foreignKey(['trailId'], 'Trail', ['id'], { onDelete: 'cascade' })],
      }),
      this.createIndex({
        table: 'CareEntry',
        index: 'CareEntry_reportId_idx_d163019e',
        columns: ['reportId'],
      }),
      this.createIndex({
        table: 'CareEntry',
        index: 'CareEntry_trailId_idx_6a33cbcf',
        columns: ['trailId'],
      }),
      this.createIndex({
        table: 'CareEntry',
        index: 'CareEntry_trailId_type_performedAt_idx_8e8ce8af',
        columns: ['trailId', 'type', 'performedAt'],
      }),
      this.createIndex({
        table: 'CareNeed',
        index: 'CareNeed_categoryId_idx_15c304f2',
        columns: ['categoryId'],
      }),
      this.createIndex({
        table: 'CareNeed',
        index: 'CareNeed_trailId_idx_6a33cbcf',
        columns: ['trailId'],
      }),
      this.createIndex({
        table: 'CareNeed',
        index: 'CareNeed_trailId_isDone_idx_2674e0d4',
        columns: ['trailId', 'isDone'],
      }),
      this.createIndex({
        table: 'Session',
        index: 'Session_accessPasswordId_idx_5f0e906f',
        columns: ['accessPasswordId'],
      }),
      this.createIndex({
        table: 'SweepPause',
        index: 'SweepPause_startedAt_idx_cac56236',
        columns: ['startedAt'],
      }),
      this.createIndex({
        table: 'Trail',
        index: 'Trail_trailAreaId_idx_95d4c115',
        columns: ['trailAreaId'],
      }),
      this.createIndex({
        table: 'TrailAlias',
        index: 'TrailAlias_trailId_idx_6a33cbcf',
        columns: ['trailId'],
      }),
      this.createIndex({
        table: 'TrailReport',
        index: 'TrailReport_trailId_createdAt_idx_2e242611',
        columns: ['trailId', 'createdAt'],
      }),
      this.createIndex({
        table: 'TrailReport',
        index: 'TrailReport_trailId_idx_6a33cbcf',
        columns: ['trailId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
