#!/usr/bin/env bash
# Run only on a trusted backup host. No plaintext dump on disk.
set -euo pipefail
umask 077
: "${PGSERVICE:?configure a libpq service with TLS verify-full and a protected passfile}"
: "${CREDIT_BACKUP_DIR:?select an encrypted backup destination}"
: "${CREDIT_RECIPIENT:?supply an absolute path to a verified public RSA certificate}"
[[ "$CREDIT_RECIPIENT" = /* && -f "$CREDIT_RECIPIENT" ]] || exit 2
[[ "$CREDIT_BACKUP_DIR" = /* && -d "$CREDIT_BACKUP_DIR" ]] || exit 2
command -v pg_dump >/dev/null
command -v openssl >/dev/null
folder=$(mktemp -d "$CREDIT_BACKUP_DIR/credit-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXXXX")
cd "$folder"
pg_dump --no-password --format=custom --schema=public --schema=credit_private --schema=baas_private |
 openssl cms -encrypt -binary -aes-256-gcm -outform DER -out app.dump.cms.part -recip "$CREDIT_RECIPIENT" -keyopt rsa_padding_mode:oaep -keyopt rsa_oaep_md:sha256
mv app.dump.cms.part app.dump.cms
sha256sum app.dump.cms > SHA256SUMS
sha256sum --check SHA256SUMS
