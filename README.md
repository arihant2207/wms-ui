# WMS UI — Warehouse Management System Frontend

React + TypeScript + Vite frontend for the Warehouse Management System.

## Live Deployment

- **UI**: `https://wms-ui-olive.vercel.app`
- **API**: `https://wms-api-v9qu.onrender.com`

> **Note:** The API runs on Render's free tier and sleeps when idle, so the first request after inactivity can be slow (cold start).

## Prerequisites

- Node.js 20+ and npm
- Running `wms-api` backend (see `../wms-api/README.md`)

## Environment Variables

Copy `.env.example` to `.env` and set the API base URL:

```bash
cp .env.example .env
```

| Variable | Description | Example |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Base URL of the Django REST API (no trailing slash) | `http://localhost:8000` |

`.env` is git-ignored and should not be committed.

## Install

```bash
npm install
```

## Run Development Server

```bash
npm run dev
```

## Run Tests

```bash
npm test
```

## Build for Production

```bash
npm run build
```

The production bundle is output to `dist/`.

## Security & Assets

- `vercel.json` configures the SPA rewrite (`/(.*) -> /index.html`) alongside `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Content-Security-Policy` (`frame-ancestors 'none'`, `connect-src 'self' https://wms-api-v9qu.onrender.com`).
- `public/favicon.svg` provides the application SVG favicon.

## Screens

### Login (`/login`)

- Authenticates via `POST /api/auth/login/` and displays inline field errors as well as a clear rate-limit message when the API returns `429`.

### Operations (`/operations`)

Accessible to `technician` and `admin` roles:

- **Shuttle Status**: Displays the shuttle identifier, current status, and battery percentage (both text and progress bar).
- **5×5 Warehouse Map**: Renders locations `A1`–`E5` in row-major order with distinct non-colour state indicators (`Transfer point`, `Free`, `Occupied`) and a legend. `A1` is the transfer point and is non-selectable. Polls `GET /api/locations/` every 10 seconds while the tab is visible and displays the API `server_time`.
- **Location Details Panel**:
  - Selecting a **free** cell opens the Load form (`pallet_number`, `barcode`, `product_name`, `quantity`) with client-side validation and `POST /api/pallets/load/`.
  - Selecting an **occupied** cell displays pallet details and an **Unload pallet** action with a confirmation dialog before calling `POST /api/locations/{code}/unload/`.

### Auditor Dashboard (`/dashboard`)

Accessible to `auditor` and `admin` roles. Refreshes every 30 seconds while the tab is visible, with independent loading, empty, and error/Retry states per section:

- **Warehouse Summary**: Live counts for storage locations, occupied, free, in-stock pallets, total quantity in stock, and `generated_at`.
- **7-Day Occupancy History**: SVG line chart from `GET /api/dashboard/occupancy-history/?days=7` with labelled axes, hover/focus point readouts, distinct `live` vs `end of day` markers, a toggleable data table, and the API's `definition` text.
- **Current Inventory**: Paginated in-stock pallets table (`limit=50`) with Previous/Next controls and `Showing X–Y of Z`.
- **Recent Activity**: Latest 20 stock movements formatted in the user's local time.

### User Administration (`/admin/users`)

Accessible to `admin` only:

- **Create User**: Creates `auditor` or `technician` accounts with client-side password validation (12–128 characters, no leading/trailing spaces) and inline API field errors.
- **Manage Users**: Lists users with role and active status; supports role changes (`auditor`/`technician` only, hidden for `admin` accounts), deactivate (with confirmation dialog) / reactivate, password reset, and clear display of backend safeguard errors.

## Verification Record

- **Local:** 41 backend tests ran `OK` with 1 skipped (the Postgres concurrency test). 21 frontend tests passed.
- **Clean clone (local SQLite, using the existing virtualenv, so `pip install` was not tested):** after `migrate`, `seed_demo` succeeded with temporary `EVAL_*` values, and `/health/` returned `ok`.
- **Hosted (Neon Postgres), checked manually:** `load`, `unload`, `location_occupied`, `pallet_number_in_use`, `barcode_in_use`, `transfer_point_not_storage`, `location_empty`.
- **Hosted UI, checked manually:** all three roles (`admin`, `auditor`, `technician`).
- **Not verified:** real concurrent requests on Postgres, and the `IntegrityError` fallback path.
