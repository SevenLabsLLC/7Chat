#!/usr/bin/env bash
# Replace objects in the DATABASE_URL database from a custom-format dump.
# Refuses to run without --yes. Does not print DATABASE_URL.
set -euo pipefail

if [[ "${1:-}" != "--yes" || -z "${2:-}" ]]; then
  echo "Usage: restore-postgres.sh --yes <dump-file>" >&2
  echo "This runs pg_restore --clean --if-exists against DATABASE_URL. It is not run without --yes." >&2
  exit 2
fi
dump="$2"
if [[ ! -f "$dump" ]]; then
  echo "Dump file not found." >&2
  exit 2
fi
if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is required. The URL is not printed." >&2
  exit 2
fi

pg_restore --dbname="$DATABASE_URL" --clean --if-exists --no-owner --no-password "$dump"
echo "Restored into the database named by DATABASE_URL. Attachment files are not restored by this command."
