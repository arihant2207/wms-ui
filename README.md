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

