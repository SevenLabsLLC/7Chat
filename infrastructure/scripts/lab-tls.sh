#!/usr/bin/env bash
# Write a 30-day self-signed certificate for a local production-shaped Compose run.
# This is not a certificate for chat.seven-labs.com and it is not a production secret.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
dir="${root}/infrastructure/nginx/certs"
mkdir -p "$dir"
openssl req -x509 -newkey rsa:2048 \
  -keyout "${dir}/privkey.pem" \
  -out "${dir}/fullchain.pem" \
  -days 30 -nodes -subj "/CN=localhost"
chmod 600 "${dir}/privkey.pem"
echo "Wrote a localhost certificate under infrastructure/nginx/certs. It expires in 30 days."
