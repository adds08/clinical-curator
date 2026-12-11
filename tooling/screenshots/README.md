# Screenshot harness (UIUX_PLAN.md §6)

Captures full-page PNGs of every configured route × viewport for the clinical
web app and the admin web app, signed in with the seeded demo credentials.
Runs Chromium via Playwright inside the official
`mcr.microsoft.com/playwright` Docker image, so no local browser/Node setup
is required.

## Layout

```
tooling/screenshots/
├── capture.mjs   # Node ESM capture script (Playwright)
├── config.mjs    # apps, routes, credentials, viewports
├── run.ps1       # Windows runner (docker run)
├── run.sh        # Linux/CI runner (docker run)
└── README.md
```

Output (gitignored workspace dir, committed as artifacts per the plan):

```
build/screenshots/
├── NOTES.md                        # redirects / login problems / role-guard notes
├── clinical-patient/
│   ├── patient-home__390x852.png
│   ├── patient-home__768x1024.png
│   └── ...
├── clinical-clinician/...
└── admin/...
```

Filename pattern: `<route-slug>__<width>x<height>.png`, e.g.
`/patient/home` → `patient-home__1280x800.png`.

## Prerequisites

1. Bring the compose stack up (includes `postgres`, `redis`, `seed`, `server`,
   `web` on :3000, `admin-web` on :3001):

   ```sh
   docker compose up -d --build
   ```

2. Wait for the seed + server to finish (`docker compose ps` — `server`
   healthy, `seed` exited 0).

3. Docker must be runnable from the shell you use (`run.ps1` / `run.sh` call
   `docker run`).

## Usage

Windows:

```powershell
pwsh tooling/screenshots/run.ps1
# custom base URLs / app filter:
pwsh tooling/screenshots/run.ps1 -ClinicalBaseUrl http://localhost:3000 -AdminBaseUrl http://localhost:3001 -Only clinical-patient,admin
```

Linux / CI:

```sh
./tooling/screenshots/run.sh
CLINICAL_BASE_URL=http://localhost:3000 ADMIN_BASE_URL=http://localhost:3001 ONLY=admin ./tooling/screenshots/run.sh
```

Environment variables understood by `capture.mjs` (the runners pass the first
three through):

| Var | Default | Meaning |
|---|---|---|
| `CLINICAL_BASE_URL` | `http://localhost:3000` | clinical web app |
| `ADMIN_BASE_URL` | `http://localhost:3001` | admin web app (`admin-web` compose service) |
| `ONLY` | _(all)_ | comma-separated app names: `clinical-patient`, `clinical-clinician`, `admin` |
| `OUT_DIR` | `build/screenshots` | output directory |
| `SETTLE_MS` | `2500` | settle delay after network idle |
| `NAV_TIMEOUT_MS` | `30000` | per-navigation timeout |
| `PLAYWRIGHT_IMAGE` | `mcr.microsoft.com/playwright:v1.49.1-jammy` | runner image tag |
| `PLAYWRIGHT_ENTRY` | _(auto)_ | explicit path to playwright's `index.mjs` (set automatically by the runners if a fallback npm install is needed) |

## Seeded credentials

From `clinical_curator_server/bin/seed.dart` (compose `seed` service runs
`seed --mode mock`):

| Account | Email | Password | Used for |
|---|---|---|---|
| Patient demo | `arjun@example.com` | `password123` | `clinical-patient` |
| Practitioner demo | `arpan@example.com` | `password123` | `clinical-clinician` |
| Admin | `admin@example.com` | `admin123` | `admin` |

Other seeded demo users (all `password123`): patients `sunita/ram/sita/deepak/
priya/krishna/maya@example.com`; practitioners `elena/anjali/bikesh/suman/
nisha/rajesh@example.com`.

> Note: an older header comment in `docker-compose.yaml` mentioned
> `patient@demo.np` / `doctor@demo.np` accounts — those do not exist in the
> seed; the comment has been corrected.

## Adding routes / viewports

Edit `tooling/screenshots/config.mjs`:

- **Routes**: use the exact path strings from
  `apps/clinical/lib/core/router/app_router.dart`,
  `packages/core/lib/router/route_names.dart`, and `apps/admin/lib/router.dart`.
  Put unauthenticated pages in `publicRoutes` (captured before sign-in) and
  authenticated pages in `routes`. Parameterized routes need a concrete value
  — use seeded FHIR ids (e.g. `/patient-chart/patient-arjun`) or add a
  placeholder and expect an empty-state capture.
- **Viewports**: append `{ name, width, height }` entries to `viewports`.
- **Apps**: duplicate an entry with a different `login`/`baseUrlEnv` to add a
  new persona or deployment.

## Known quirks / assumptions to verify

- **Flutter web renders to a canvas.** DOM selectors for the login form only
  work because the browser is launched with `--force-renderer-accessibility`
  (forces Flutter semantics on). If that ever stops working, `capture.mjs`
  falls back to keyboard-driven input (Tab/type/Enter) — the clinical login
  screen **prefills** `arjun@example.com` / `password123`, so typed text
  appends to the prefilled values in the fallback path.
- **networkidle is best-effort.** The Serverpod realtime WebSocket keeps the
  page from ever reaching network idle; the script caps the wait at 10 s and
  always applies `SETTLE_MS` afterwards. Tune `SETTLE_MS` up if screenshots
  catch skeletons mid-flight.
- **Role guards.** The clinical router gates on authentication only (role
  decides the home screen, not route access); an admin account signing into
  the clinical app is rejected client-side ("Admin accounts must sign in at
  the admin console"). The admin app redirects unauthenticated users to
  `/admin/login` and rejects non-admin accounts. Any unexpected redirect is
  captured as-is and recorded in `build/screenshots/NOTES.md`.
- **First-run onboarding.** The clinical app may redirect a first login to
  `/onboarding`; this is noted in `NOTES.md` rather than treated as a failure.
- **`apps/admin` has no `web/` folder** in the repo. If the `admin-web` image
  build fails at `flutter build web`, run
  `flutter create --platforms=web .` inside `apps/admin` and commit the
  generated `web/` folder.
- Parameterized clinical routes with server-generated ids (booking
  appointment detail/reschedule, encounter workspace/summary, hospital
  detail, verification detail) are intentionally **not** in the default
  config — their ids are not stable in the seed. Add them with concrete ids
  if needed.