#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# INFINOX Trading Academy — Verified PostgreSQL Restore Script
# Usage:
#   BACKUP_ENCRYPTION_PASSPHRASE="..." ./infra/scripts/restore-db.sh <backup.sql.gz.enc> --yes-overwrite
# ==============================================================================

if [ "$#" -lt 2 ] || [ "$2" != "--yes-overwrite" ]; then
  echo "Usage: BACKUP_ENCRYPTION_PASSPHRASE=... $0 <path/to/backup.sql.gz.enc> --yes-overwrite" >&2
  exit 1
fi

ENC_FILE="$1"
SHA_FILE="${ENC_FILE}.sha256"
PG_CONTAINER="${PG_CONTAINER:-infinox-postgres}"
POSTGRES_USER="${POSTGRES_USER:-infinox_app}"
POSTGRES_DB="${POSTGRES_DB:-infinox_academy}"

if [ ! -f "$ENC_FILE" ] || [ ! -f "$SHA_FILE" ]; then
  echo "[ERROR] Backup file or companion .sha256 file missing: $ENC_FILE" >&2
  exit 1
fi

if [ -z "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]; then
  echo "[ERROR] BACKUP_ENCRYPTION_PASSPHRASE must be set to decrypt the backup." >&2
  exit 1
fi

echo "[INFO] Verifying SHA-256 integrity checksum..."
sha256sum -c "$SHA_FILE"

TMP_SQL="$(mktemp /tmp/infinox_restore_XXXXXX.sql)"
trap 'rm -f "$TMP_SQL"' EXIT

echo "[INFO] Decrypting and decompressing archive..."
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -in "$ENC_FILE" \
  -pass env:BACKUP_ENCRYPTION_PASSPHRASE | gzip -dc > "$TMP_SQL"

echo "[INFO] Restoring into PostgreSQL database '${POSTGRES_DB}'..."
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -qx "$PG_CONTAINER"; then
  docker exec -i "$PG_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" < "$TMP_SQL"
elif [ -n "${DATABASE_URL:-}" ] && command -v psql >/dev/null 2>&1; then
  psql -v ON_ERROR_STOP=1 "$DATABASE_URL" < "$TMP_SQL"
else
  echo "[ERROR] Neither running Docker container '${PG_CONTAINER}' nor local psql + DATABASE_URL is available." >&2
  exit 1
fi

echo "[OK] Database restore verified and completed cleanly."
