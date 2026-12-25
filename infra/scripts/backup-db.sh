#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# INFINOX Trading Academy — Encrypted PostgreSQL Backup Script
# Usage:
#   BACKUP_ENCRYPTION_PASSPHRASE="..." ./infra/scripts/backup-db.sh
# Optional env:
#   BACKUP_DIR=/var/backups/infinox-academy
#   RETENTION_DAYS=30
#   PG_CONTAINER=infinox-postgres
#   POSTGRES_USER=infinox_app
#   POSTGRES_DB=infinox_academy
# ==============================================================================

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
PG_CONTAINER="${PG_CONTAINER:-infinox-postgres}"
POSTGRES_USER="${POSTGRES_USER:-infinox_app}"
POSTGRES_DB="${POSTGRES_DB:-infinox_academy}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if [ -z "${BACKUP_ENCRYPTION_PASSPHRASE:-}" ]; then
  echo "[ERROR] BACKUP_ENCRYPTION_PASSPHRASE must be set to encrypt production database backups." >&2
  exit 1
fi

RAW_GZ="${BACKUP_DIR}/infinox_academy_${TIMESTAMP}.sql.gz"
ENC_FILE="${RAW_GZ}.enc"
SHA_FILE="${ENC_FILE}.sha256"

echo "[INFO] Starting compressed pg_dump for database '${POSTGRES_DB}'..."
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -qx "$PG_CONTAINER"; then
  docker exec "$PG_CONTAINER" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges --clean --if-exists | gzip -9 > "$RAW_GZ"
elif [ -n "${DATABASE_URL:-}" ] && command -v pg_dump >/dev/null 2>&1; then
  pg_dump "$DATABASE_URL" --no-owner --no-privileges --clean --if-exists | gzip -9 > "$RAW_GZ"
else
  echo "[ERROR] Neither running Docker container '${PG_CONTAINER}' nor local pg_dump + DATABASE_URL is available." >&2
  exit 1
fi

echo "[INFO] Encrypting backup using AES-256-CBC + PBKDF2..."
openssl enc -aes-256-cbc -salt -pbkdf2 -iter 200000 \
  -in "$RAW_GZ" \
  -out "$ENC_FILE" \
  -pass env:BACKUP_ENCRYPTION_PASSPHRASE

# Remove unencrypted gzip immediately after encryption succeeds
rm -f "$RAW_GZ"
chmod 600 "$ENC_FILE"

sha256sum "$ENC_FILE" > "$SHA_FILE"
chmod 600 "$SHA_FILE"

echo "[INFO] Backup completed: ${ENC_FILE}"
echo "[INFO] Checksum written: ${SHA_FILE}"

# Prune backups older than retention window
find "$BACKUP_DIR" -type f \( -name "infinox_academy_*.sql.gz.enc" -o -name "infinox_academy_*.sha256" \) -mtime +"$RETENTION_DAYS" -delete
echo "[INFO] Retention pruning complete (kept last ${RETENTION_DAYS} days)."
