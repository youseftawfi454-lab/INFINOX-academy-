#!/usr/bin/env bash
set -euo pipefail

# Convenience shell wrapper for apps/api/scripts/encrypt-video-hls.mjs
# Usage:
#   ./apps/api/scripts/encrypt-video-hls.sh --input ./lesson.mp4 --video-id intro-lesson-01 --out ./video-storage

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec node "${SCRIPT_DIR}/encrypt-video-hls.mjs" "$@"
