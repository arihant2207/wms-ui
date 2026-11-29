# Warehouse Management System

A 5x5 warehouse (A1 is the transfer point, 24 storage locations) with pallet load and unload, a shuttle status page, an auditor dashboard and user administration. React + TypeScript frontend, Django REST Framework API.

## Links

- UI repository: https://github.com/arihant2207/wms-ui
- API repository: https://github.com/arihant2207/wms-api ([setup README](https://github.com/arihant2207/wms-api/blob/8bad5d10afe47a07b6b2486dbc50734b4e11cb1d/README.md))
- Hosted UI: https://wms-ui-olive.vercel.app
- Login: https://wms-ui-olive.vercel.app/login
- Hosted API: https://wms-api-v9qu.onrender.com
- [DESIGN.md](DESIGN.md) | [AI_USAGE.md](AI_USAGE.md)

Hosting: Vercel (UI), Render free web service (API), Neon Postgres (database). The API sleeps when idle, so the first request can take about a minute.

Demo usernames: `demo_admin`, `demo_auditor`, `demo_technician`. Passwords are not stored in the repositories.

## Supported runtimes

- Python 3.13 (verified on 3.13.1)
- Node.js 22.12+ or 24+

## Run locally (PowerShell)

### API (in the wms-api folder)

Set the six variables `EVAL_ADMIN_USERNAME`, `EVAL_ADMIN_PASSWORD`, `EVAL_AUDITOR_USERNAME`, `EVAL_AUDITOR_PASSWORD`, `EVAL_TECHNICIAN_USERNAME` and `EVAL_TECHNICIAN_PASSWORD` with your own disposable values (passwords: 12-128 characters, no whitespace). Then:

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
$env:DJANGO_DEBUG="true"
$env:DJANGO_ALLOWED_HOSTS="127.0.0.1,localhost"
$env:CORS_ALLOWED_ORIGINS="http://127.0.0.1:5173"
$env:LOGIN_THROTTLE_RATE="1000/min"
python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

SQLite is used when `DATABASE_URL` is not set. `SQLITE_PATH` sets the database file.

### UI (in the wms-ui folder)

```powershell
npm install
$env:HOST="127.0.0.1"
$env:PORT="5173"
$env:VITE_API_BASE_URL="http://127.0.0.1:8000"
npm start
```

## Tests

With both local servers running, set the same six `EVAL_*` variables in the test terminal:

```powershell
npx playwright install chromium
$env:UI_BASE_URL="http://127.0.0.1:5173"
$env:API_BASE_URL="http://127.0.0.1:8000"
npm test
```

`npm test` runs Playwright (Chromium). A JSON report is written to `PLAYWRIGHT_JSON_OUTPUT_FILE` if set. Unit tests: `npm run test:unit`. API tests (in wms-api, with `DJANGO_DEBUG=true`): `python manage.py test`.

### Recorded results

| Suite | Result |
| --- | --- |
| Playwright, local | 7 of 7 passed |
| Frontend unit | 27 passed, build succeeded |
| Backend | 46 tests OK, 1 skipped (Postgres concurrency) |

### Playwright approach

Tests run against a running local UI and API with seeded demo accounts, using one worker. Role credentials come from the EVAL_* variables. Stock tests pick free cells, use unique IDs and clean up loaded stock.

Covered: login and navigation per role; load through the dialog, pallet details and unload; duplicate pallet number error; auditor access to the map (no stock actions on a free cell), the dashboard and the shuttle page; an API change appearing on an open map within 5 seconds; creating and deactivating a user, who then cannot log in; a 390px mobile check for horizontal overflow and dialog fit.

A clean clone from GitHub on separate ports passed 7 of 7 in two consecutive runs.

Gaps: Chromium and local servers only. Not checked end to end: auditor view of an occupied cell, shuttle identifier and status values, dashboard figures and chart, form validation, password reset, role change, admin safeguards, inventory pagination, token expiry and concurrent loads.

## Environment variables

### UI

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | API URL. Falls back to `API_BASE_URL`, then `REACT_APP_API_BASE_URL` |
| `HOST`, `PORT` | Development server address |
| `UI_BASE_URL`, `BASE_URL` | Playwright UI target |
| `API_BASE_URL` | API used by Playwright setup calls |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | JSON report path |

### API

| Variable | Purpose |
| --- | --- |
| `DJANGO_DEBUG` | `true` for local runs only. Default is false |
| `DJANGO_SECRET_KEY` | Required when debug is false |
| `DJANGO_ALLOWED_HOSTS` | Allowed hostnames |
| `CORS_ALLOWED_ORIGINS` | Allowed UI origins |
| `CSRF_TRUSTED_ORIGINS` | Optional |
| `DATABASE_URL` | Hosted Postgres connection |
| `DATABASE_SSL_REQUIRE` | Database SSL setting |
| `SQLITE_PATH` | Local SQLite file |
| `DJANGO_SECURE_COOKIES`, `DJANGO_SECURE_SSL_REDIRECT`, `DJANGO_SECURE_HSTS_SECONDS` | Production HTTPS settings |
| `LOGIN_THROTTLE_RATE` | Login limit, default `10/min` |
| `EVAL_*` (six) | Demo accounts read by `seed_demo` |

## Known limitations

- Login throttling is basic only. It is per process, and because `NUM_PROXIES` is unset, it can be bypassed by changing `X-Forwarded-For`.
- API docs are public and Django admin uses the default `/admin/` path.
- Real concurrent requests on Postgres and the `IntegrityError` fallback are not verified.
- Free-tier cold starts: the first request after idle time is slow.
- Sample history is not regenerated when seeding again, so without new activity the hosted 7-day chart becomes flat.
