#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# INFINOX Trading Academy — cPanel PostgreSQL Setup (Manual Terminal Script)
# Runs prisma migrate deploy (NEVER migrate dev / db push --force-reset).
# Usage:
#   bash scripts/cpanel-db-setup.sh [--seed]
# ==============================================================================

RUN_SEED=false
for arg in "$@"; do
  case "$arg" in
    --seed)
      RUN_SEED=true
      ;;
    *)
      echo "[ERROR] Unknown argument: $arg (allowed: --seed)" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
APP_DIR="${ROOT_DIR}/app"

if [ ! -d "${APP_DIR}" ]; then
  APP_DIR="${ROOT_DIR}"
fi

ENV_FILE="${ROOT_DIR}/.env"
if [ -f "${ENV_FILE}" ]; then
  # Parse DATABASE_URL without printing any value or sourcing arbitrary shell code.
  if [ -z "${DATABASE_URL:-}" ]; then
    DB_LINE=$(grep -E '^[[:space:]]*(export[[:space:]]+)?DATABASE_URL=' "${ENV_FILE}" | tail -n1 || true)
    if [ -n "${DB_LINE}" ]; then
      DB_VAL="${DB_LINE#*=}"
      DB_VAL="${DB_VAL#"${DB_VAL%%[![:space:]]*}"}"
      DB_VAL="${DB_VAL%"${DB_VAL##*[![:space:]]}"}"
      DB_VAL="${DB_VAL#\"}"
      DB_VAL="${DB_VAL%\"}"
      DB_VAL="${DB_VAL#\'}"
      DB_VAL="${DB_VAL%\'}"
      export DATABASE_URL="${DB_VAL}"
    fi
  fi
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "[ERROR] DATABASE_URL is not set in environment or ${ENV_FILE}." >&2
  exit 1
fi

case "${DATABASE_URL}" in
  postgresql://*|postgres://*)
    echo "[OK] DATABASE_URL scheme verified (value redacted)."
    ;;
  *)
    echo "[ERROR] DATABASE_URL must start with postgresql:// or postgres://." >&2
    exit 1
    ;;
esac

PRISMA_BIN="${APP_DIR}/node_modules/.bin/prisma"
SCHEMA_PATH="${APP_DIR}/prisma/schema.prisma"

if [ ! -x "${PRISMA_BIN}" ]; then
  echo "[ERROR] Bundled Prisma CLI not found or not executable at: ${PRISMA_BIN}" >&2
  exit 1
fi

if [ ! -f "${SCHEMA_PATH}" ]; then
  echo "[ERROR] Prisma schema not found at: ${SCHEMA_PATH}" >&2
  exit 1
fi

echo "[INFO] Running prisma migrate deploy..."
(
  cd "${APP_DIR}"
  "${PRISMA_BIN}" migrate deploy --schema="prisma/schema.prisma"
)
echo "[OK] Prisma migrations deployed successfully."

if [ "${RUN_SEED}" = true ]; then
  SEED_JS=""
  for candidate in \
    "${APP_DIR}/dist/prisma/seed.js" \
    "${APP_DIR}/dist/seed.js"; do
    if [ -f "${candidate}" ]; then
      SEED_JS="${candidate}"
      break
    fi
  done

  if [ -n "${SEED_JS}" ]; then
    echo "[INFO] Running compiled seed script: ${SEED_JS}"
    (
      cd "${APP_DIR}"
      node "${SEED_JS}"
    )
    echo "[OK] Seed script finished."
  elif [ -x "${APP_DIR}/node_modules/.bin/ts-node" ] && [ -f "${APP_DIR}/prisma/seed.ts" ]; then
    echo "[INFO] Running TypeScript seed script via bundled ts-node..."
    (
      cd "${APP_DIR}"
      "${APP_DIR}/node_modules/.bin/ts-node" --transpile-only "prisma/seed.ts"
    )
    echo "[OK] Seed script finished."
  else
    echo "[ERROR] No compiled seed JS (dist/prisma/seed.js) or ts-node available to run --seed." >&2
    exit 1
  fi
fi

echo "[DONE] cPanel PostgreSQL setup complete."
