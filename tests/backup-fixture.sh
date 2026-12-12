#!/usr/bin/env bash
# Synthetic dump stream only. Exercises encryption and failure handling, not a hosted pg_dump.
set -euo pipefail
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export PGSERVICE=synthetic CREDIT_BACKUP_DIR="$dir" CREDIT_RECIPIENT="$dir/public.pem"
openssl req -x509 -newkey rsa:3072 -nodes -subj /CN=synthetic -keyout "$dir/private.pem" -out "$CREDIT_RECIPIENT" -days 1 2>/dev/null
printf '#!/bin/sh\nprintf "CREDIT_FIXTURE"\nexit "${RESULT:-0}"\n' >"$dir/pg_dump"
chmod 700 "$dir/pg_dump"
export PATH="$dir:$PATH"
bash scripts/backup-logico.sh
test "$(openssl cms -decrypt -binary -inform DER -inkey "$dir/private.pem" -in "$dir"/credit-*/app.dump.cms)" = CREDIT_FIXTURE
if RESULT=1 bash scripts/backup-logico.sh; then exit 1;fi
test "$(find "$dir" -name SHA256SUMS | wc -l)" = 1
echo 'OK: isolated encryption, decrypt and failed producer'
