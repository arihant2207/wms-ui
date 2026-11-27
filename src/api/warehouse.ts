import { apiFetch } from "./client";
import type {
  LoadPalletPayload,
  LocationsResponse,
  ShuttleStatus,
  StockOperationResponse,
} from "../types/warehouse";

export function getLocations(): Promise<LocationsResponse> {
  return apiFetch<LocationsResponse>("/api/locations/", {
    method: "GET",
  });
}

export function getShuttle(): Promise<ShuttleStatus> {
  return apiFetch<ShuttleStatus>("/api/shuttle/", {
    method: "GET",
  });
}

export function loadPallet(
  payload: LoadPalletPayload,
): Promise<StockOperationResponse> {
  return apiFetch<StockOperationResponse>("/api/pallets/load/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function unloadLocation(code: string): Promise<StockOperationResponse> {
  return apiFetch<StockOperationResponse>(
    `/api/locations/${encodeURIComponent(code)}/unload/`,
    {
      method: "POST",
    },
  );
}

