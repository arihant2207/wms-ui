# WMS UI — Warehouse Management System Frontend

React + TypeScript + Vite frontend for the Warehouse Management System.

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

## Screens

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



