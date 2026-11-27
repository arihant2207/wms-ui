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


