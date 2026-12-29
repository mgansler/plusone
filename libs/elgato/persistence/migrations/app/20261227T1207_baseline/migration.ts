#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/ce85269e9f46c3d64db99394a05ff3122ff4122ec97b666572cc8816163a2774/contract';
import endContract from '../../snapshots/ce85269e9f46c3d64db99394a05ff3122ff4122ec97b666572cc8816163a2774/contract.json' with { type: 'json' };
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
        table: 'Color',
        columns: [
          col('brightness', 'INTEGER', {
            notNull: true,
            codecRef: { codecId: 'sqlite/integer@1' },
          }),
          col('hue', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('saturation', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('temperature', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
        ],
      }),
      this.createTable({
        table: 'Command',
        columns: [
          col('hash', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [unique(['hash']), unique(['name'])],
      }),
      this.createTable({
        table: 'CommandAction',
        columns: [
          col('brightness', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('commandId', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('hue', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('id', 'INTEGER PRIMARY KEY AUTOINCREMENT'),
          col('macAddress', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('on', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/boolean@1' } }),
          col('powerOnly', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/boolean@1' } }),
          col('saturation', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
          col('temperature', 'INTEGER', { codecRef: { codecId: 'sqlite/integer@1' } }),
        ],
        constraints: [foreignKey(['commandId'], 'Command', ['id'], { onDelete: 'cascade' })],
      }),
      this.createTable({
        table: 'Device',
        columns: [
          col('address', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('displayName', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('lastSeen', 'TEXT', { codecRef: { codecId: 'sqlite/datetime@1' } }),
          col('macAddress', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('port', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('sunrise', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('sunset', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('type', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['macAddress'])],
      }),
      this.createTable({
        table: 'DiscoveredDevice',
        columns: [
          col('displayName', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('fqdn', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('host', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('id', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('ipv4', 'TEXT', { codecRef: { codecId: 'sqlite/text@1' } }),
          col('isControlled', 'INTEGER', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'sqlite/boolean@1' },
          }),
          col('macAddress', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
          col('port', 'INTEGER', { notNull: true, codecRef: { codecId: 'sqlite/integer@1' } }),
          col('productName', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [primaryKey(['id']), unique(['macAddress'])],
      }),
      this.createTable({
        table: 'Location',
        columns: [
          col('latitude', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('longitude', 'REAL', { notNull: true, codecRef: { codecId: 'sqlite/real@1' } }),
          col('name', 'TEXT', { notNull: true, codecRef: { codecId: 'sqlite/text@1' } }),
        ],
        constraints: [unique(['name'])],
      }),
      this.createIndex({
        table: 'CommandAction',
        index: 'CommandAction_commandId_idx_42eb0152',
        columns: ['commandId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
