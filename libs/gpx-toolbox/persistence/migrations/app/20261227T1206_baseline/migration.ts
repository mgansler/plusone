#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3499be38cf07229dfaad03d8e9d990f1443568c3658972e795c7cb059596ffb0/contract';
import endContract from '../../snapshots/3499be38cf07229dfaad03d8e9d990f1443568c3658972e795c7cb059596ffb0/contract.json' with { type: 'json' };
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
        table: 'activities',
        columns: [
          col('activityType', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('avgHr', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('duration', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('maxHr', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('notes', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('riddenAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('routeId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('stravaActivityId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('title', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('userId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('weather', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['stravaActivityId']),
          foreignKey(['routeId'], 'routes', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'identities',
        columns: [
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('email', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('provider', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('subject', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('userId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['provider', 'subject']),
          foreignKey(['userId'], 'users', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'routes',
        columns: [
          col('activityType', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('description', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('distance', 'REAL', { codecRef: { codecId: 'sqlite/real@1' } }),
          col('elevationGain', 'REAL', { codecRef: { codecId: 'sqlite/real@1' } }),
          col('gpxContent', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('maxLat', 'REAL', { codecRef: { codecId: 'sqlite/real@1' } }),
          col('maxLng', 'REAL', { codecRef: { codecId: 'sqlite/real@1' } }),
          col('minLat', 'REAL', { codecRef: { codecId: 'sqlite/real@1' } }),
          col('minLng', 'REAL', { codecRef: { codecId: 'sqlite/real@1' } }),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('notes', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('polyline', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/json@1' } }),
          col('ratingTags', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/json@1' } }),
          col('source', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('stats', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/json@1' } }),
          col('status', 'TEXT', {
            notNull: true,
            default: lit('planned'),
            codecRef: { codecId: 'sqlite/text@1' },
          }),
          col('stravaActivityId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('stravaRouteId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('updatedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('userId', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['id']), unique(['stravaActivityId']), unique(['stravaRouteId'])],
      }),
      this.createTable({
        table: 'strava_connections',
        columns: [
          col('accessToken', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('connectedAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('refreshToken', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('stravaId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('tokenExpiresAt', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('userId', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [
          primaryKey(['userId']),
          unique(['stravaId']),
          foreignKey(['userId'], 'users', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createTable({
        table: 'users',
        columns: [
          col('avatarUrl', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('createdAt', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('email', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('name', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        table: 'activities',
        index: 'activities_routeId_idx_91ae2fd6',
        columns: ['routeId'],
      }),
      this.createIndex({
        table: 'identities',
        index: 'identities_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        table: 'routes',
        index: 'routes_userId_minLat_maxLat_idx_84e01fdf',
        columns: ['userId', 'minLat', 'maxLat'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
