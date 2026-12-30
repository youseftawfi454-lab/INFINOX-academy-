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
PGPASS_FILE=""

cleanup() {
  if [ -n "${PGPASS_FILE:-}" ]; then
    rm -f "$PGPASS_FILE"
  fi
  rm -f "$RAW_GZ"
}
trap cleanup EXIT

prepare_pgpass_from_database_url() {
  PGPASS_FILE="$(mktemp /tmp/infinox_pgpass_XXXXXX)"
  chmod 600 "$PGPASS_FILE"

  local parsed=""
  if command -v node >/dev/null 2>&1; then
    parsed="$(node -e '
      const u = new URL(process.env.DATABASE_URL);
      const esc = (v) => String(v).replace(/\\/g, "\\\\").replace(/:/g, "\\:");
      const host = u.hostname || "127.0.0.1";
      const port = u.port || "5432";
      const db = decodeURIComponent((u.pathname || "/postgres").replace(/^\/+/, "")) || "postgres";
      const user = decodeURIComponent(u.username || "");
      const pass = decodeURIComponent(u.password || "");
      const sslmode = u.searchParams.get("sslmode") || "";
      process.stdout.write([host, port, db, user, sslmode, `${esc(host)}:${esc(port)}:${esc(db)}:${esc(user)}:${esc(pass)}`].join("\t"));
    ')"
    IFS=$'\t' read -r PG_HOST PG_PORT PG_DB PG_USER PG_SSLMODE PGPASS_LINE <<< "$parsed"
  else
    local rest="${DATABASE_URL#*://}"
    local auth_host="${rest%%/*}"
    local path_query="${rest#*/}"
    local db_part="${path_query%%\?*}"
    local query_part=""
    if [[ "$path_query" == *\?* ]]; then
      query_part="${path_query#*\?}"
    fi
    local user_pass=""
    local host_port="$auth_host"
    if [[ "$auth_host" == *@* ]]; then
      user_pass="${auth_host%@*}"
      host_port="${auth_host#*@}"
    fi
    PG_USER="${user_pass%%:*}"
    local pg_pass=""
    if [[ "$user_pass" == *:* ]]; then
      pg_pass="${user_pass#*:}"
    fi
    PG_HOST="${host_port%%:*}"
    PG_PORT="5432"
    if [[ "$host_port" == *:* ]]; then
      PG_PORT="${host_port#*:}"
    fi
    PG_DB="${db_part:-postgres}"
    PG_SSLMODE=""
    if [[ "$query_part" =~ sslmode=([^&]+) ]]; then
      PG_SSLMODE="${BASH_REMATCH[1]}"
    fi
    local esc_pass="${pg_pass//\\/\\\\}"
    esc_pass="${esc_pass//:/\\:}"
    local esc_user="${PG_USER//\\/\\\\}"
    esc_user="${esc_user//:/\\:}"
    PGPASS_LINE="${PG_HOST}:${PG_PORT}:${PG_DB}:${esc_user}:${esc_pass}"
  fi

  printf '%s\n' "$PGPASS_LINE" > "$PGPASS_FILE"
  export PGPASSFILE="$PGPASS_FILE"
  export PGHOST="$PG_HOST"
  export PGPORT="$PG_PORT"
  export PGDATABASE="$PG_DB"
  export PGUSER="$PG_USER"
  if [ -n "${PG_SSLMODE:-}" ]; then
    export PGSSLMODE="$PG_SSLMODE"
  fi
}

echo "[INFO] Starting compressed pg_dump for database '${POSTGRES_DB}'..."
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -qx "$PG_CONTAINER"; then
  docker exec "$PG_CONTAINER" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges --clean --if-exists | gzip -9 > "$RAW_GZ"
elif [ -n "${DATABASE_URL:-}" ] && command -v pg_dump >/dev/null 2>&1; then
  prepare_pgpass_from_database_url
  pg_dump -w --no-owner --no-privileges --clean --if-exists | gzip -9 > "$RAW_GZ"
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
