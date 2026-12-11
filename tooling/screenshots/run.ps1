# Runs the screenshot capture inside the Playwright Docker image.
# Prereq: the compose stack is up (docker compose up -d --build) and both
# web services are serving (clinical :3000, admin-web :3001).
#
# Usage:
#   pwsh tooling/screenshots/run.ps1
#   pwsh tooling/screenshots/run.ps1 -ClinicalBaseUrl http://localhost:3000 -AdminBaseUrl http://localhost:3001
#   pwsh tooling/screenshots/run.ps1 -Only clinical-patient,admin

param(
    [string]$ClinicalBaseUrl = 'http://localhost:3000',
    [string]$AdminBaseUrl = 'http://localhost:3001',
    [string]$PlaywrightImage = 'mcr.microsoft.com/playwright:v1.49.1-jammy',
    [string]$Only = ''
)

$ErrorActionPreference = 'Stop'

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

# The image ships browsers only (/ms-playwright, PLAYWRIGHT_BROWSERS_PATH set);
# install the matching playwright npm package (pinned to the image's browser
# build) with browser download skipped, then point capture.mjs at it.
docker run --rm --ipc=host `
    -v "${RepoRoot}:/work" `
    -w /work `
    -e CLINICAL_BASE_URL=$ClinicalBaseUrl `
    -e ADMIN_BASE_URL=$AdminBaseUrl `
    -e ONLY=$Only `
    -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 `
    $PlaywrightImage `
    bash -lc "node tooling/screenshots/proxy.mjs & npm install --no-save --prefix /tmp/pw playwright@1.49.1 >/dev/null 2>&1 && PLAYWRIGHT_ENTRY=/tmp/pw/node_modules/playwright/index.mjs node tooling/screenshots/capture.mjs"

if ($LASTEXITCODE -ne 0) {
    throw "docker run failed with exit code $LASTEXITCODE"
}