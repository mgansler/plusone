#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/c75d809318b7c336bd08d5736a772717cb41a602a1f1852ef84b14fd81c43228/contract';
import endContract from '../../snapshots/c75d809318b7c336bd08d5736a772717cb41a602a1f1852ef84b14fd81c43228/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  foreignKey,
  lit,
  unique,
} from '@prisma/orm-sqlite/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'SunriseSunset',
        columns: [
          col('date', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('sunrise', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('sunset', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('trailAreaId', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
        ],
        constraints: [
          unique(['trailAreaId', 'date']),
          foreignKey(['trailAreaId'], 'TrailArea', ['id']),
        ],
      }),
      this.createTable({
        table: 'Trail',
        columns: [
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('trailAreaId', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
        ],
        constraints: [foreignKey(['trailAreaId'], 'TrailArea', ['id'])],
      }),
      this.createTable({
        table: 'TrailArea',
        columns: [
          col('country', 'TEXT', {
            notNull: true,
            default: lit('unknown'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('latitude', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('longitude', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('state', 'TEXT', {
            notNull: true,
            default: lit('unknown'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('threshold', 'REAL', {
            notNull: true,
            default: lit(0.33),
            codecRef: { codecId: 'sqlite/real@1' },
          }),
        ],
        constraints: [unique(['name'])],
      }),
      this.createTable({
        table: 'TrailName',
        columns: [
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('trailId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
        ],
        constraints: [foreignKey(['trailId'], 'Trail', ['id'])],
      }),
      this.createTable({
        table: 'WeatherData',
        columns: [
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('rain', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('snowDepth', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('snowfall', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('soilMoisture0To1cm', 'REAL', {
            notNull: true,
            codecRef: { codecId: 'sqlite/real@1' },
          }),
          col('soilMoisture1To3cm', 'REAL', {
            notNull: true,
            codecRef: { codecId: 'sqlite/real@1' },
          }),
          col('soilMoisture3To9cm', 'REAL', {
            notNull: true,
            codecRef: { codecId: 'sqlite/real@1' },
          }),
          col('soilMoisture9To27cm', 'REAL', {
            notNull: true,
            codecRef: { codecId: 'sqlite/real@1' },
          }),
          col('soilTemperature0cm', 'REAL', {
            notNull: true,
            codecRef: { codecId: 'sqlite/real@1' },
          }),
          col('soilTemperature6cm', 'REAL', {
            notNull: true,
            codecRef: { codecId: 'sqlite/real@1' },
          }),
          col('temperature2m', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('time', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('trailAreaId', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('windGusts10m', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
        ],
        constraints: [
          unique(['trailAreaId', 'time']),
          foreignKey(['trailAreaId'], 'TrailArea', ['id']),
        ],
      }),
      this.createIndex({
        table: 'SunriseSunset',
        index: 'SunriseSunset_trailAreaId_idx_95d4c115',
        columns: ['trailAreaId'],
      }),
      this.createIndex({
        table: 'Trail',
        index: 'Trail_trailAreaId_idx_95d4c115',
        columns: ['trailAreaId'],
      }),
      this.createIndex({
        table: 'TrailName',
        index: 'TrailName_trailId_idx_6a33cbcf',
        columns: ['trailId'],
      }),
      this.createIndex({
        table: 'WeatherData',
        index: 'WeatherData_trailAreaId_idx_95d4c115',
        columns: ['trailAreaId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
