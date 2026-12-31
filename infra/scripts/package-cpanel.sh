#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# INFINOX Trading Academy — Unified cPanel Packaging Script (web + api)
# Usage:
#   bash infra/scripts/package-cpanel.sh [--target=web|api|all] [--zip]
# ==============================================================================

TARGET="all"
CREATE_ZIP=false

for arg in "$@"; do
  case "$arg" in
    --target=web|--target=api|--target=all)
      TARGET="${arg#--target=}"
      ;;
    --zip)
      CREATE_ZIP=true
      ;;
    *)
      echo "[ERROR] Unknown argument: $arg (allowed: --target=web|api|all --zip)" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
DIST_ROOT="${REPO_ROOT}/dist-cpanel"

make_zip() {
  local src_dir="$1"
  local zip_path="$2"
  rm -f "${zip_path}"
  if command -v zip >/dev/null 2>&1; then
    (
      cd "${src_dir}"
      zip -rq "${zip_path}" .
    )
  else
    node -e '
      const { execFileSync } = require("node:child_process");
      const [src, out] = process.argv.slice(1);
      execFileSync("python3", ["-c", `
import os, sys, zipfile
src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(src):
        for name in files:
            full = os.path.join(root, name)
            rel = os.path.relpath(full, src)
            zf.write(full, rel)
      `, src, out], { stdio: "inherit" });
    ' "${src_dir}" "${zip_path}"
  fi
  echo "[OK] Created archive: ${zip_path}"
}

package_web() {
  echo "=== Packaging apps/web for cPanel (Phusion Passenger) ==="
  local web_dir="${REPO_ROOT}/apps/web"
  local out_dir="${DIST_ROOT}/web"
  local standalone_src="${web_dir}/.next/standalone"
  local static_src="${web_dir}/.next/static"
  local public_src="${web_dir}/public"

  if [ ! -d "${standalone_src}" ]; then
    echo "[ERROR] Missing ${standalone_src}. Build apps/web first with output: 'standalone'." >&2
    exit 1
  fi
  if [ ! -d "${static_src}" ]; then
    echo "[ERROR] Missing ${static_src}. Build apps/web first." >&2
    exit 1
  fi

  rm -rf "${out_dir}"
  mkdir -p "${out_dir}/standalone"

  cp "${web_dir}/cpanel/app.js" "${out_dir}/app.js"
  cp -a "${standalone_src}/." "${out_dir}/standalone/"

  local server_path=""
  if [ -f "${out_dir}/standalone/apps/web/server.js" ]; then
    server_path="${out_dir}/standalone/apps/web/server.js"
  elif [ -f "${out_dir}/standalone/server.js" ]; then
    server_path="${out_dir}/standalone/server.js"
  else
    echo "[ERROR] Could not locate server.js inside ${out_dir}/standalone/" >&2
    exit 1
  fi

  local server_dir
  server_dir="$(dirname "${server_path}")"
  mkdir -p "${server_dir}/.next"
  cp -a "${static_src}" "${server_dir}/.next/static"

  if [ -d "${public_src}" ]; then
    cp -a "${public_src}" "${server_dir}/public"
  fi

  if [ -f "${web_dir}/.env.cpanel.example" ]; then
    cp "${web_dir}/.env.cpanel.example" "${out_dir}/.env.example"
  elif [ -f "${web_dir}/.env.example" ]; then
    echo "[WARN] Missing ${web_dir}/.env.cpanel.example; falling back to ${web_dir}/.env.example." >&2
    cp "${web_dir}/.env.example" "${out_dir}/.env.example"
  else
    echo "[ERROR] Missing ${web_dir}/.env.cpanel.example and ${web_dir}/.env.example; cannot package web environment template." >&2
    exit 1
  fi

  # Defensive exclusion of secrets, source maps, caches, tests, unused three, and deprecated PNG
  find "${out_dir}" -type f \( -name '.env' -o -name '.env.local' -o -name '.env.*.local' -o -name '*.map' -o -name 'infinox-q-hero.png' \) -delete
  find "${out_dir}" -type d \( -name 'cache' -o -name '__tests__' -o -name 'test' -o -name 'tests' \) -prune -exec rm -rf {} +
  rm -rf "${out_dir}/standalone/node_modules/three" "${out_dir}/standalone/node_modules/@types/three" \
    "${out_dir}/standalone/apps/web/node_modules/three" "${out_dir}/standalone/apps/web/node_modules/@types/three"

  if ! find "${server_dir}/.next/static/css" -type f -name '*.css' | grep -q .; then
    echo "[ERROR] No compiled CSS file found inside ${server_dir}/.next/static/css" >&2
    exit 1
  fi

  echo "[OK] Web package verified at ${out_dir} (server: ${server_path})"

  if [ "${CREATE_ZIP}" = true ]; then
    make_zip "${out_dir}" "${DIST_ROOT}/infinox-web-cpanel.zip"
  fi
}

package_api() {
  echo "=== Packaging apps/api for cPanel (Phusion Passenger + PostgreSQL) ==="
  local api_dir="${REPO_ROOT}/apps/api"
  local out_dir="${DIST_ROOT}/api"
  local app_out="${out_dir}/app"
  local dist_src="${api_dir}/dist"

  if [ ! -d "${dist_src}" ]; then
    echo "[ERROR] Missing ${dist_src}. Build apps/api first." >&2
    exit 1
  fi
  if [ ! -d "${api_dir}/node_modules/.prisma/client" ]; then
    echo "[ERROR] Missing ${api_dir}/node_modules/.prisma/client. Run prisma generate first." >&2
    exit 1
  fi

  rm -rf "${out_dir}"
  mkdir -p "${app_out}" "${out_dir}/scripts"

  cp "${api_dir}/cpanel/app.js" "${out_dir}/app.js"
  cp -a "${dist_src}" "${app_out}/dist"
  cp -a "${api_dir}/prisma" "${app_out}/prisma"
  cp "${api_dir}/package.json" "${app_out}/package.json"
  cp "${api_dir}/package-lock.json" "${app_out}/package-lock.json"
  cp "${api_dir}/scripts/cpanel-db-setup.sh" "${out_dir}/scripts/cpanel-db-setup.sh"
  chmod +x "${out_dir}/scripts/cpanel-db-setup.sh"
  if [ -f "${api_dir}/.env.cpanel.example" ]; then
    cp "${api_dir}/.env.cpanel.example" "${out_dir}/.env.example"
  elif [ -f "${api_dir}/.env.example" ]; then
    echo "[WARN] Missing ${api_dir}/.env.cpanel.example; falling back to ${api_dir}/.env.example." >&2
    cp "${api_dir}/.env.example" "${out_dir}/.env.example"
  else
    echo "[ERROR] Missing ${api_dir}/.env.cpanel.example and ${api_dir}/.env.example; cannot package API environment template." >&2
    exit 1
  fi

  # Copy node_modules, prune devDependencies safely inside staging only,
  # then explicitly restore Prisma CLI, engines, and generated .prisma/client
  # so `scripts/cpanel-db-setup.sh` can run `prisma migrate deploy` without internet/npm.
  cp -a "${api_dir}/node_modules" "${app_out}/node_modules"
  if ! (cd "${app_out}" && npm prune --omit=dev --ignore-scripts --no-audit --no-fund); then
    echo "[ERROR] npm prune --omit=dev failed inside ${app_out}; verify apps/api dependencies with npm ci before packaging." >&2
    exit 1
  fi

  # Ensure @prisma/client, .prisma/client, prisma CLI, and @prisma/engines remain intact.
  mkdir -p "${app_out}/node_modules/@prisma" "${app_out}/node_modules/.prisma" "${app_out}/node_modules/.bin"
  if [ -d "${api_dir}/node_modules/.prisma/client" ]; then
    rm -rf "${app_out}/node_modules/.prisma/client"
    cp -a "${api_dir}/node_modules/.prisma/client" "${app_out}/node_modules/.prisma/client"
  fi
  if [ -d "${api_dir}/node_modules/@prisma/client" ]; then
    rm -rf "${app_out}/node_modules/@prisma/client"
    cp -a "${api_dir}/node_modules/@prisma/client" "${app_out}/node_modules/@prisma/client"
  fi
  if [ -d "${api_dir}/node_modules/@prisma/engines" ]; then
    rm -rf "${app_out}/node_modules/@prisma/engines"
    cp -a "${api_dir}/node_modules/@prisma/engines" "${app_out}/node_modules/@prisma/engines"
  fi
  if [ -d "${api_dir}/node_modules/prisma" ]; then
    rm -rf "${app_out}/node_modules/prisma"
    cp -a "${api_dir}/node_modules/prisma" "${app_out}/node_modules/prisma"
    ln -sf "../prisma/build/index.js" "${app_out}/node_modules/.bin/prisma"
    chmod +x "${app_out}/node_modules/prisma/build/index.js" 2>/dev/null || true
  fi

  local main_entry=""
  if [ -f "${app_out}/dist/main.js" ]; then
    main_entry="${app_out}/dist/main.js"
  elif [ -f "${app_out}/dist/src/main.js" ]; then
    main_entry="${app_out}/dist/src/main.js"
  else
    echo "[ERROR] Missing compiled main.js inside ${app_out}/dist/" >&2
    exit 1
  fi

  if [ ! -f "${app_out}/prisma/schema.prisma" ]; then
    echo "[ERROR] Missing ${app_out}/prisma/schema.prisma" >&2
    exit 1
  fi
  if [ ! -d "${app_out}/node_modules/.prisma/client" ]; then
    echo "[ERROR] Missing ${app_out}/node_modules/.prisma/client after packaging" >&2
    exit 1
  fi
  if [ ! -x "${app_out}/node_modules/.bin/prisma" ]; then
    echo "[ERROR] Missing executable ${app_out}/node_modules/.bin/prisma after packaging" >&2
    exit 1
  fi
  for required_pkg in "@nestjs/core" "@nestjs/common" "@prisma/client" "argon2" "ioredis" "zod"; do
    if [ ! -d "${app_out}/node_modules/${required_pkg}" ]; then
      echo "[ERROR] Missing required production dependency '${required_pkg}' in ${app_out}/node_modules" >&2
      exit 1
    fi
  done

  echo "[OK] API package verified at ${out_dir} (entry: ${main_entry})"

  if [ "${CREATE_ZIP}" = true ]; then
    make_zip "${out_dir}" "${DIST_ROOT}/infinox-api-cpanel.zip"
  fi
}

mkdir -p "${DIST_ROOT}"

case "${TARGET}" in
  web)
    package_web
    ;;
  api)
    package_api
    ;;
  all)
    package_web
    package_api
    ;;
esac

echo "[DONE] Packaging complete (target=${TARGET}, zip=${CREATE_ZIP})."
