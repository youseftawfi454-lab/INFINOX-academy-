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
PGPASS_FILE=""

cleanup() {
  rm -f "$TMP_SQL"
  if [ -n "${PGPASS_FILE:-}" ]; then
    rm -f "$PGPASS_FILE"
  fi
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

echo "[INFO] Decrypting and decompressing archive..."
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -in "$ENC_FILE" \
  -pass env:BACKUP_ENCRYPTION_PASSPHRASE | gzip -dc > "$TMP_SQL"

echo "[INFO] Restoring into PostgreSQL database '${POSTGRES_DB}'..."
if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -qx "$PG_CONTAINER"; then
  docker exec -i "$PG_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" < "$TMP_SQL"
elif [ -n "${DATABASE_URL:-}" ] && command -v psql >/dev/null 2>&1; then
  prepare_pgpass_from_database_url
  psql -w -v ON_ERROR_STOP=1 < "$TMP_SQL"
else
  echo "[ERROR] Neither running Docker container '${PG_CONTAINER}' nor local psql + DATABASE_URL is available." >&2
  exit 1
fi

echo "[OK] Database restore verified and completed cleanly."
