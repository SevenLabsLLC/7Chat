#!/usr/bin/env bash
# Write a Postgres custom-format dump of 7Chat. Does not print DATABASE_URL.
# Redis is not dumped: sessions and messages are in Postgres. Presence and rate-limit counters are not the record.
# When UPLOAD_DIR is a directory, attachment bytes are archived next to the dump. S3 objects are not downloaded.
set -euo pipefail

out_dir="${1:-}"
if [[ -z "$out_dir" || ! -d "$out_dir" ]]; then
  echo "Usage: backup-postgres.sh <output-directory>" >&2
  echo "Reads DATABASE_URL. Writes 7chat-<utc>.dump and, when UPLOAD_DIR exists, a tar of that directory." >&2
  exit 2
fi
if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is required. The URL is not printed." >&2
  exit 2
fi

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
dest="${out_dir%/}/7chat-${stamp}.dump"
pg_dump --dbname="$DATABASE_URL" --format=custom --no-owner --no-password --file="$dest"
echo "Wrote ${dest}"

if [[ -n "${UPLOAD_DIR:-}" && -d "$UPLOAD_DIR" ]]; then
  tar_dest="${out_dir%/}/7chat-uploads-${stamp}.tar"
  tar -cf "$tar_dest" -C "$UPLOAD_DIR" .
  echo "Wrote ${tar_dest}"
else
  echo "UPLOAD_DIR is not a directory, so local attachment bytes were not archived."
fi
echo "Redis was not archived. Account, message, and session rows are in the Postgres dump."
