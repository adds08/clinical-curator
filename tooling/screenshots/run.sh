#!/usr/bin/env bash
# Runs the screenshot capture inside the Playwright Docker image.
# Prereq: the compose stack is up (docker compose up -d --build) and both
# web services are serving (clinical :3000, admin-web :3001).
#
# Usage:
#   ./tooling/screenshots/run.sh
#   CLINICAL_BASE_URL=http://localhost:3000 ADMIN_BASE_URL=http://localhost:3001 ./tooling/screenshots/run.sh
#   ONLY=clinical-patient,admin ./tooling/screenshots/run.sh

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

CLINICAL_BASE_URL="${CLINICAL_BASE_URL:-http://localhost:3000}"
ADMIN_BASE_URL="${ADMIN_BASE_URL:-http://localhost:3001}"
PLAYWRIGHT_IMAGE="${PLAYWRIGHT_IMAGE:-mcr.microsoft.com/playwright:v1.49.1-jammy}"
ONLY="${ONLY:-}"

# The image ships browsers only (/ms-playwright, PLAYWRIGHT_BROWSERS_PATH set);
# install the matching playwright npm package (pinned to the image's browser
# build) with browser download skipped, then point capture.mjs at it.
docker run --rm --ipc=host \
  -v "${REPO_ROOT}:/work" \
  -w /work \
  -e CLINICAL_BASE_URL="${CLINICAL_BASE_URL}" \
  -e ADMIN_BASE_URL="${ADMIN_BASE_URL}" \
  -e ONLY="${ONLY}" \
  -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
  -e PLAYWRIGHT_VERSION="${PLAYWRIGHT_VERSION:-1.49.1}" \
  "${PLAYWRIGHT_IMAGE}" \
  bash -lc 'node tooling/screenshots/proxy.mjs & npm install --no-save --prefix /tmp/pw "playwright@${PLAYWRIGHT_VERSION}" >/dev/null 2>&1 && PLAYWRIGHT_ENTRY=/tmp/pw/node_modules/playwright/index.mjs node tooling/screenshots/capture.mjs'