# Prisma ORM 8 Upgrade

## Runtime scope

`feeds` uses the stable PostgreSQL 18 runtime. The other six persistence packages use the Prisma 8 SQLite Early Access runtime. Their emitted contracts are under `libs/*/persistence/src/lib/contract`; reviewed baseline plans are under each persistence package's `migrations/app` directory.

## Before deploying

The Prisma 8 baselines start where the last Prisma 7 migration of each application ends. The Prisma 7 migrations themselves are gone from the persistence packages; their SQL is kept in `tools/prisma/fixtures/prisma7` for tests, and their names in `tools/prisma/prisma7-migrations.ts`.

- Every production database must have applied all of them. Deploy the last Prisma 7 release first if in doubt. The startup refuses a database whose `_prisma_migrations` misses one of them, or lists one it does not know, and leaves it untouched.
- Take the deployment's normal restorable backup of each database.

## Application startup upgrade

The Prisma upgrade runner (`tools/prisma/startup-upgrade.ts`) is bundled into each backend's production image together with its Prisma config, emitted contract, and migration tree. The application's entrypoint runs it after installing runtime dependencies and before starting `main.js`; deployed hosts do not need a repository checkout.

At startup the runner reads Prisma's migration status and the database:

- **Signed database** (every start after the upgrade) or **empty database**: it only runs `prisma db migrate --no-advance-ref`.
- **Unsigned database with application tables or a Prisma 7 history**: it checks the Prisma 7 history (see above), adopts the database as described below, and then runs `prisma db migrate --no-advance-ref`.

Any error stops startup, and the application does not start. Prisma CLI telemetry is disabled for these commands.

### Adopting a PostgreSQL database (feeds)

The feeds contract is read from the Prisma 7 schema (`prisma7Schema`), so the database Prisma 7 built already satisfies it. The runner signs it with `prisma db sign --no-advance-ref`.

### Adopting a SQLite database

A SQLite database built by Prisma 7 cannot be signed in place. SQLite has no Prisma 7 contract form, and the Prisma 8 contract differs from what Prisma 7 created:

- index names carry a hash, and foreign keys get their own index,
- unique constraints are table constraints, not `CREATE UNIQUE INDEX … _key`,
- columns are declared `INTEGER`/`TEXT` rather than `BOOLEAN`/`DECIMAL`/`DATETIME`/`JSONB`.

`prisma db update` is no way out either: it would drop and recreate the `Boolean` columns without their data.

The runner therefore rebuilds the database:

1. It applies the Prisma 8 baseline to a working copy next to the database (`.<name>.prisma8-upgrade-*`); the copy is signed.
2. It copies every row into it and converts the values whose storage changed:
   - **`DateTime`:** Prisma 7 wrote milliseconds since 1970, and SQL defaults such as `CURRENT_TIMESTAMP` wrote `YYYY-MM-DD HH:MM:SS`. Both become the ISO text Prisma 8 writes (`2024-01-01T00:00:00.000Z`). Text without an offset is read as UTC.
   - **`Decimal`:** SQLite kept the values in Prisma 7's `DECIMAL` columns as numbers, which the Prisma 8 codec cannot read. They become decimal text.
   - **`Boolean`:** checked to be `0` or `1`.
   - **AUTOINCREMENT counters:** carried over, so deleted ids are not handed out again.

   String fields such as `SunriseSunset.date` and `MeterReading.readingDate` are copied unchanged. The copy refuses tables or columns the contract does not describe, values it cannot convert, broken foreign keys, and differing row counts.

3. It runs `prisma db verify` on the working copy.
4. It writes a `VACUUM INTO` backup of the Prisma 7 database to `PRISMA_UPGRADE_BACKUP_DIR`.
5. It replaces the database with the working copy in one rename.

Until the rename the Prisma 7 database is only read. If anything fails, the working copy is deleted, and a leftover one from an interrupted start is deleted on the next start. Without a configured `PRISMA_UPGRADE_BACKUP_DIR`, adoption fails before anything is changed.

Each SQLite deployment's Compose file mounts a dedicated persistent volume at `PRISMA_UPGRADE_BACKUP_DIR`. Keep that volume when replacing or rolling back application containers. Use one application instance at a time for each SQLite file.

### Rolling back

After the adoption, the database only works with Prisma 8. To go back to the Prisma 7 release:

1. Stop the application.
2. Copy the backup `PRISMA_UPGRADE_BACKUP_DIR/<app>-prisma7-<timestamp>.db` over the database file.
3. Start the Prisma 7 image.

Data written after the upgrade is lost.

## Testing the upgrade

`nx run prisma-tools:test` builds a Prisma 7 database for every SQLite application from the fixtures and adopts it with the real Prisma CLI. It also checks that converted rows read back through the Prisma 8 runtime. The PostgreSQL path is not covered by these tests: test it against a dump of the production feeds database before deploying.

## Further schema changes

Examples of persistence project names are `feeds-persistence`, `gpx-toolbox-persistence`, and `trailcare-persistence`. The configured application deploy executor runs `prisma db migrate`; the development push executor runs `prisma db update`. New schema changes should use `nx run <persistence-project>:prisma-migrate` to create a reviewed migration plan before deploy.
