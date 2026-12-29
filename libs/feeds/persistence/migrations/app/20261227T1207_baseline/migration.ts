#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/8cf801c978a49b7d42e4169a9322c4f9a44a558be6d42a9338665e107081f895/contract';
import endContract from '../../snapshots/8cf801c978a49b7d42e4169a9322c4f9a44a558be6d42a9338665e107081f895/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createNativeEnumType({ schema: 'public', typeName: 'Order', members: ['ASC', 'DESC'] }),
      this.createTable({
        schema: 'public',
        table: 'Article',
        columns: [
          col('content', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('date', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('feedId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('guid', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('link', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('title', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'Feed',
        columns: [
          col('feedUrl', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('originalTitle', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'RecentlyRead',
        columns: [
          col('articleId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('cursor', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('userId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('email', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('isAdmin', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('password', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('refreshToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('username', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'UserArticle',
        columns: [
          col('articleId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('cursor', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('starred', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('unread', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('userId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'UserFeed',
        columns: [
          col('disabled', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('expandContent', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('feedId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('includeRead', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('order', '"Order"', {
            notNull: true,
            default: lit('DESC'),
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'Order' } },
          }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'UserTag',
        columns: [
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: '_UserFeedToUserTag',
        columns: [
          col('A', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('B', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['A', 'B'], { name: '_UserFeedToUserTag_AB_pkey' })],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Article',
        index: 'Article_guid_feedId_key',
        columns: ['guid', 'feedId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Feed',
        index: 'Feed_feedUrl_key',
        columns: ['feedUrl'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'RecentlyRead',
        index: 'RecentlyRead_cursor_key',
        columns: ['cursor'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'RecentlyRead',
        index: 'RecentlyRead_userId_articleId_key',
        columns: ['userId', 'articleId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'User',
        index: 'User_username_key',
        columns: ['username'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'UserArticle',
        index: 'UserArticle_cursor_key',
        columns: ['cursor'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'UserArticle',
        index: 'UserArticle_userId_articleId_key',
        columns: ['userId', 'articleId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'UserFeed',
        index: 'UserFeed_userId_feedId_key',
        columns: ['userId', 'feedId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'UserTag',
        index: 'UserTag_userId_name_key',
        columns: ['userId', 'name'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: '_UserFeedToUserTag',
        index: '_UserFeedToUserTag_B_index',
        columns: ['B'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Article',
        foreignKey: {
          name: 'Article_feedId_fkey',
          columns: ['feedId'],
          references: { schema: 'public', table: 'Feed', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'RecentlyRead',
        foreignKey: {
          name: 'RecentlyRead_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'RecentlyRead',
        foreignKey: {
          name: 'RecentlyRead_articleId_fkey',
          columns: ['articleId'],
          references: { schema: 'public', table: 'Article', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'UserArticle',
        foreignKey: {
          name: 'UserArticle_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'UserArticle',
        foreignKey: {
          name: 'UserArticle_articleId_fkey',
          columns: ['articleId'],
          references: { schema: 'public', table: 'Article', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'UserFeed',
        foreignKey: {
          name: 'UserFeed_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'UserFeed',
        foreignKey: {
          name: 'UserFeed_feedId_fkey',
          columns: ['feedId'],
          references: { schema: 'public', table: 'Feed', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'UserTag',
        foreignKey: {
          name: 'UserTag_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: '_UserFeedToUserTag',
        foreignKey: {
          name: '_UserFeedToUserTag_B_fkey',
          columns: ['B'],
          references: { schema: 'public', table: 'UserTag', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: '_UserFeedToUserTag',
        foreignKey: {
          name: '_UserFeedToUserTag_A_fkey',
          columns: ['A'],
          references: { schema: 'public', table: 'UserFeed', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
