#!/bin/sh
# Applies db/migrations/*.sql in filename order, once each.
# Applied versions are tracked in the schema_migrations table.
set -eu

: "${DATABASE_URL:?DATABASE_URL is not set}"
MIGRATIONS_DIR=/db/migrations

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c \
  "SET client_min_messages = warning; CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());"

for f in $(ls "$MIGRATIONS_DIR"/*.sql | sort); do
  version=$(basename "$f")
  applied=$(psql "$DATABASE_URL" -tA -c "SELECT 1 FROM schema_migrations WHERE version = '$version'")
  if [ "$applied" = "1" ]; then
    echo "skip   $version"
    continue
  fi
  echo "apply  $version"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q --single-transaction \
    -f "$f" \
    -c "INSERT INTO schema_migrations (version) VALUES ('$version')"
done

echo "migrations up to date"
