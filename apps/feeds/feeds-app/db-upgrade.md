# PostgreSQL major-version upgrade

This runbook describes a downtime-based logical upgrade of the production `feeds` database to PostgreSQL 19. It uses a new, version-named Docker volume and keeps the previous database volume available for rollback.

The production Compose configuration starts the app and database together. The app runs `prisma migrate deploy` on startup, so do not run the deployment pipeline until the restore is complete and verified. Do not start the app as a way to initialize the new database.

## Before you start

- Schedule a maintenance window and pause the deployment pipeline.
- Confirm the target PostgreSQL version and image. The commands below match `postgres:19.0-alpine3.25` and the Compose volume `feeds-postgres-19`.
- Load the production `FEEDS_DATABASE_PASSWORD` from the secret store in the shell that will run these commands. Do not put the password directly in command history or commit it.
- The production Compose project uses its default container names: `feeds-app-app-1` for the app and `feeds-app-database-1` for PostgreSQL. Verify these with `docker ps` before proceeding.
- Confirm the target volume `feeds-postgres-19` does not already contain a database. If it exists, inspect it and stop rather than overwriting or reusing unknown data.
- Keep the previous database container, image, and volume. Do not run `docker compose down -v` or `docker volume rm` during this procedure.

## 1. Set variables and inspect the current database

Set the known production container names and inspect the running containers:

Keep this shell session open for the command blocks below; they reuse the exported variables and the `check_feeds_db` function.

```sh
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'

export APP_CONTAINER='feeds-app-app-1'
export OLD_DB_CONTAINER='feeds-app-database-1'
export TARGET_IMAGE='postgres:19.0-alpine3.25'
export TARGET_VOLUME='feeds-postgres-19'
export TARGET_CONTAINER='feeds-postgres-19-restore'
export BACKUP_FILE="$PWD/feeds-before-postgres-19.dump"
export SOURCE_CHECK_FILE="$PWD/feeds-before-postgres-19-check.txt"
export TARGET_CHECK_FILE="$PWD/feeds-after-postgres-19-check.txt"
: "${FEEDS_DATABASE_PASSWORD:?Load the production password from the secret store first}"
```

Check the source version and volume mount before stopping anything:

```sh
docker exec "$OLD_DB_CONTAINER" psql -U postgres -d feeds -Atc 'SHOW server_version;'
docker inspect --format '{{range .Mounts}}{{printf "%s -> %s\n" .Name .Destination}}{{end}}' "$OLD_DB_CONTAINER"
docker exec "$OLD_DB_CONTAINER" psql -U postgres -d feeds -c 'SELECT current_database() AS db, pg_database_size(current_database()) AS bytes, pg_size_pretty(pg_database_size(current_database())) AS pretty;'
docker exec "$OLD_DB_CONTAINER" psql -U postgres -d postgres -c '\du'
docker exec "$OLD_DB_CONTAINER" psql -U postgres -d postgres -c '\db'
docker volume ls --filter "name=$TARGET_VOLUME"
```

Define this check once. It lists the schema, counts rows in each Feeds model and its tag-link table, and checks that every modeled foreign-key reference resolves:

Run this setup block in the same SSH shell session as the commands below. Paste the whole block—from `set -o pipefail` through the final `}`—without the Markdown code fences; it defines the `check_feeds_db` function but does not check the database yet. Later `check_feeds_db ...` commands run the check and save its output. You do not need to create a separate script file. Keep the shell session open so the exported variables and function remain available.

```sh
set -o pipefail
check_feeds_db() {
  local container="$1"
  docker exec -i "$container" psql -v ON_ERROR_STOP=1 -U postgres -d feeds <<'SQL' || return 1
\echo '--- public tables ---'
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
\echo '--- columns ---'
SELECT table_name, column_name, udt_name, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;
\echo '--- constraints ---'
SELECT conrelid::regclass AS table_name, conname, contype, convalidated
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
ORDER BY 1, 2;
\echo '--- indexes ---'
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;
\echo '--- application row counts ---'
SELECT 'Article' AS table_name, count(*) AS row_count FROM "Article"
UNION ALL SELECT 'Feed', count(*) FROM "Feed"
UNION ALL SELECT 'RecentlyRead', count(*) FROM "RecentlyRead"
UNION ALL SELECT 'User', count(*) FROM "User"
UNION ALL SELECT 'UserArticle', count(*) FROM "UserArticle"
UNION ALL SELECT 'UserFeed', count(*) FROM "UserFeed"
UNION ALL SELECT 'UserTag', count(*) FROM "UserTag"
UNION ALL SELECT '_UserFeedToUserTag', count(*) FROM "_UserFeedToUserTag"
ORDER BY table_name;
\echo '--- orphaned foreign-key references (all values should be zero) ---'
SELECT 'Article.feedId -> Feed.id' AS relation, count(*) AS orphaned_rows
FROM "Article" a LEFT JOIN "Feed" f ON f.id = a."feedId" WHERE f.id IS NULL
UNION ALL SELECT 'UserArticle.userId -> User.id', count(*)
FROM "UserArticle" ua LEFT JOIN "User" u ON u.id = ua."userId" WHERE u.id IS NULL
UNION ALL SELECT 'UserArticle.articleId -> Article.id', count(*)
FROM "UserArticle" ua LEFT JOIN "Article" a ON a.id = ua."articleId" WHERE a.id IS NULL
UNION ALL SELECT 'UserFeed.userId -> User.id', count(*)
FROM "UserFeed" uf LEFT JOIN "User" u ON u.id = uf."userId" WHERE u.id IS NULL
UNION ALL SELECT 'UserFeed.feedId -> Feed.id', count(*)
FROM "UserFeed" uf LEFT JOIN "Feed" f ON f.id = uf."feedId" WHERE f.id IS NULL
UNION ALL SELECT 'UserTag.userId -> User.id', count(*)
FROM "UserTag" ut LEFT JOIN "User" u ON u.id = ut."userId" WHERE u.id IS NULL
UNION ALL SELECT 'RecentlyRead.userId -> User.id', count(*)
FROM "RecentlyRead" rr LEFT JOIN "User" u ON u.id = rr."userId" WHERE u.id IS NULL
UNION ALL SELECT 'RecentlyRead.articleId -> Article.id', count(*)
FROM "RecentlyRead" rr LEFT JOIN "Article" a ON a.id = rr."articleId" WHERE a.id IS NULL
UNION ALL SELECT '_UserFeedToUserTag.A -> UserFeed.id', count(*)
FROM "_UserFeedToUserTag" j LEFT JOIN "UserFeed" uf ON uf.id = j."A" WHERE uf.id IS NULL
UNION ALL SELECT '_UserFeedToUserTag.B -> UserTag.id', count(*)
FROM "_UserFeedToUserTag" j LEFT JOIN "UserTag" ut ON ut.id = j."B" WHERE ut.id IS NULL
ORDER BY relation;
SQL
}
```

The existing Compose configuration uses the `postgres` role. If production has application-created roles beyond PostgreSQL's built-in roles, or non-default tablespaces, stop here and plan their migration too: a `pg_dump` of `feeds` does not include cluster-wide roles or tablespaces.

## 2. Stop writers and create a verified backup

Stop the app and any other process that can write to the database. Leave PostgreSQL running until the dump has completed:

```sh
docker stop "$APP_CONTAINER"
check_feeds_db "$OLD_DB_CONTAINER" | tee "$SOURCE_CHECK_FILE"
docker exec "$OLD_DB_CONTAINER" pg_dump -U postgres -d feeds -Fc > "$BACKUP_FILE"
test -s "$BACKUP_FILE"
docker exec -i "$OLD_DB_CONTAINER" pg_restore --list < "$BACKUP_FILE" > /dev/null
chmod 600 "$BACKUP_FILE"
```

Keep a second copy of the dump in the approved backup location before proceeding. Once the dump is verified, stop the old database to prevent further writes:

```sh
docker stop "$OLD_DB_CONTAINER"
```

Do not remove the old container or its volume.

## 3. Start PostgreSQL 19 on the new volume

First confirm that `docker volume ls` showed no existing `feeds-postgres-19` volume, then create it and start only PostgreSQL. No port is published, and no app container is started:

```sh
docker volume create "$TARGET_VOLUME"
docker run -d \
  --name "$TARGET_CONTAINER" \
  --restart=no \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD="$FEEDS_DATABASE_PASSWORD" \
  -e POSTGRES_DB=feeds \
  --mount "type=volume,source=$TARGET_VOLUME,target=/var/lib/postgresql" \
  "$TARGET_IMAGE"
```

Wait for PostgreSQL to accept connections. If it does not become ready, inspect `docker logs "$TARGET_CONTAINER"` and do not continue:

```sh
for attempt in $(seq 1 60); do
  if docker exec "$TARGET_CONTAINER" pg_isready -U postgres -d feeds; then break; fi
  sleep 2
done
docker exec "$TARGET_CONTAINER" pg_isready -U postgres -d feeds
```

The mount point must remain `/var/lib/postgresql`, matching the production Compose configuration.

## 4. Restore and validate

Check the archive again, then restore it into the database initialized by the container. `--no-owner --no-acl` makes the restored objects owned by the configured `postgres` user and avoids applying source-cluster grants that may refer to other roles.

```sh
docker exec -i "$TARGET_CONTAINER" pg_restore --list < "$BACKUP_FILE" > /dev/null
docker exec -i "$TARGET_CONTAINER" pg_restore \
  -U postgres -d feeds --no-owner --no-acl < "$BACKUP_FILE"
```

Verify the server version and database size. Compare the exact byte count with the source value recorded earlier; a smaller physical size after a logical restore does not by itself indicate missing data. Run the same schema and application-data checks as before the dump, then compare the saved outputs. The schema, index definitions, and row counts should match, and every orphaned-reference count should be zero:

```sh
docker exec "$TARGET_CONTAINER" psql -U postgres -d feeds -c 'SHOW server_version;'
docker exec "$TARGET_CONTAINER" psql -U postgres -d feeds -c 'SELECT current_database() AS db, pg_database_size(current_database()) AS bytes, pg_size_pretty(pg_database_size(current_database())) AS pretty;'
check_feeds_db "$TARGET_CONTAINER" | tee "$TARGET_CHECK_FILE"
diff -u "$SOURCE_CHECK_FILE" "$TARGET_CHECK_FILE"
```

`diff` should produce no output and exit with status 0. Do not proceed if the restore reports errors, the check command fails, the outputs differ, or any orphaned-reference count is nonzero. Investigate any differences before starting the deployment pipeline.

## 5. Hand the database to the deployment pipeline

Stop and remove only the temporary container. Do not pass `-v`; the named volume must remain in place for Compose to use:

```sh
docker stop "$TARGET_CONTAINER"
docker rm "$TARGET_CONTAINER"
docker volume inspect "$TARGET_VOLUME"
```

Now run the deployment pipeline with the updated production Compose configuration. Its `database` service will start on the existing `feeds-postgres-19` volume, and its `app` service will start afterward and run Prisma migrations. Confirm the running database container mounts `feeds-postgres-19` at `/var/lib/postgresql`, then perform application-level read/write and feed-processing smoke tests. The `/health` endpoint alone is not sufficient database verification.

## Rollback and retention

- Keep the old database volume and its known-good PostgreSQL image until the upgraded service has been accepted and the retention period has passed.
- Before switching back, stop the app and deploy the previous database image with its original volume; never start an old data directory with a different PostgreSQL major version.
- After the new app has accepted writes, those writes are not present in the old volume. A rollback then requires a deliberate data-recovery/reconciliation plan, not just switching volumes.
- Prisma migrations run when the app starts. If they change the schema, account for that separately before rolling back the application or database.
- Do not delete either volume as part of routine rollback or cleanup. Remove the retained old volume only after explicit approval and a verified backup/retention decision.
