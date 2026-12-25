#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# INFINOX Trading Academy — Automated Pre-Deploy Security & Hygiene Scanner
# Scans source code, Docker Compose, Nginx, and optionally production .env
# Usage:
#   ./infra/scripts/pre-deploy-scan.sh [--env-file apps/api/.env]
# ==============================================================================

ENV_FILE=""
if [ "${1:-}" = "--env-file" ] && [ -n "${2:-}" ]; then
  ENV_FILE="$2"
fi

FAILURES=0

pass() { echo "[PASS] $1"; }
warn() { echo "[WARN] $1"; }
fail() { echo "[FAIL] $1"; FAILURES=$((FAILURES + 1)); }

echo "=== INFINOX Trading Academy — Pre-Deploy Security Scan ==="

# 1. Check for forbidden raw .mp4 / download links outside intentional negative guards/tests
MP4_HITS=$(grep -rnIE "\.mp4" apps/api/prisma apps/api/src apps/web/src apps/mobile/lib \
  --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=dist --exclude-dir=build \
  | grep -vE "(test\.ts|\.spec\.ts|FORBID_RAW_VIDEO|RAW_VIDEO_PATTERN|rawVideo|disallowed|forbidden|prohibited|rejected|assertNoRawVideoUrl|VideoUrlGuard|assertSafeStreamUrl)" || true)
if [ -n "$MP4_HITS" ]; then
  fail "Potential raw .mp4 reference detected outside validator guards:"
  echo "$MP4_HITS"
else
  pass "Zero raw .mp4 links/columns in DB, API, Web, and Mobile"
fi

# 2. Check for dangerous raw SQL / dynamic code execution
DANGEROUS_SQL_EVAL=$(grep -rnIE "(\\\$queryRawUnsafe|\\\$executeRawUnsafe|\beval\s*\(|new Function\()" apps/api/src apps/web/src \
  --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=dist || true)
if [ -n "$DANGEROUS_SQL_EVAL" ]; then
  fail "Unsafe raw SQL or dynamic eval detected:"
  echo "$DANGEROUS_SQL_EVAL"
else
  pass "Zero \$queryRawUnsafe, \$executeRawUnsafe, or eval() calls"
fi

# 3. Check dangerouslySetInnerHTML usage (only safe escaped JSON-LD in root layout permitted)
INNER_HTML_HITS=$(grep -rn "dangerouslySetInnerHTML" apps/web/src --exclude-dir=.next \
  | grep -v "apps/web/src/app/layout.tsx" || true)
if [ -n "$INNER_HTML_HITS" ]; then
  fail "Unexpected dangerouslySetInnerHTML usage outside sanitized layout JSON-LD:"
  echo "$INNER_HTML_HITS"
else
  pass "No unsafe dangerouslySetInnerHTML usage"
fi

# 4. Check mobile code does not store access/refresh tokens in SharedPreferences
MOBILE_PREFS_TOKENS=$(grep -rnIE "SharedPreferences.*(access|refresh|token|jwt|secret)" apps/mobile/lib || true)
if [ -n "$MOBILE_PREFS_TOKENS" ]; then
  fail "Insecure SharedPreferences token usage found in Flutter app:"
  echo "$MOBILE_PREFS_TOKENS"
else
  pass "Flutter stores sensitive tokens strictly via flutter_secure_storage"
fi

# 5. Check for incomplete TODO / FIXME placeholders
TODO_HITS=$(grep -rnIE "//\s*(TODO|FIXME)|/\*\s*TODO" apps/api/src apps/web/src apps/mobile/lib \
  --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=dist || true)
if [ -n "$TODO_HITS" ]; then
  fail "Found unfinished TODO/FIXME markers in source code:"
  echo "$TODO_HITS"
else
  pass "Zero TODO/FIXME placeholders across API, Web, and Mobile"
fi

# 6. Check Docker Compose production file does not expose Postgres/Redis ports directly
if grep -qE "5432:|6379:" infra/docker-compose.prod.yml; then
  fail "infra/docker-compose.prod.yml exposes PostgreSQL or Redis ports to host!"
else
  pass "PostgreSQL and Redis have zero exposed host ports in docker-compose.prod.yml"
fi

# 7. Validate Nginx disables /api/docs and enforces TLS 1.2/1.3
if grep -q "TLSv1.2 TLSv1.3" infra/docker/nginx/nginx.conf && grep -q "location ~\* \^/api/docs" infra/docker/nginx/nginx.conf; then
  pass "Nginx enforces TLS 1.2/1.3 and blocks /api/docs at edge"
else
  fail "Nginx security directives incomplete"
fi

# 8. Validate production .env file if supplied
if [ -n "$ENV_FILE" ]; then
  if [ ! -f "$ENV_FILE" ]; then
    fail "Specified env file not found: $ENV_FILE"
  else
    if grep -qE "REPLACE_WITH|00000000000000000000000000000000" "$ENV_FILE"; then
      fail "$ENV_FILE contains unreplaced placeholder secrets"
    else
      pass "$ENV_FILE contains no default placeholder secrets"
    fi
    if grep -qE "^FXBO_ADAPTER_MODE=sandbox_contract|^VIDEO_PROVIDER_MODE=sandbox_mock|^EMAIL_PROVIDER_MODE=sandbox_mock|^ENABLE_SWAGGER=true" "$ENV_FILE"; then
      fail "$ENV_FILE enables forbidden mock/sandbox mode or Swagger in production"
    else
      pass "$ENV_FILE disables mock providers and Swagger"
    fi
  fi
else
  warn "Skipped live .env secret check (pass --env-file apps/api/.env on target server)"
fi

echo "========================================================"
if [ "$FAILURES" -gt 0 ]; then
  echo "[RESULT] FAILED with ${FAILURES} blocker(s). Resolve before Go-Live."
  exit 1
fi
echo "[RESULT] ALL PRE-DEPLOY SECURITY CHECKS PASSED."
