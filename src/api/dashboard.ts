import { apiFetch } from "./client";
import type {
  ActivityResponse,
  DashboardSummary,
  OccupancyHistoryResponse,
  PaginatedInventoryResponse,
} from "../types/dashboard";

export function getDashboardSummary(): Promise<DashboardSummary> {
  return apiFetch<DashboardSummary>("/api/dashboard/summary/", {
    method: "GET",
  });
}

export function getOccupancyHistory(
  days = 7,
): Promise<OccupancyHistoryResponse> {
  return apiFetch<OccupancyHistoryResponse>(
    `/api/dashboard/occupancy-history/?days=${days}`,
    {
      method: "GET",
    },
  );
}

export function getInventory(
  limit = 50,
  offset = 0,
): Promise<PaginatedInventoryResponse> {
  return apiFetch<PaginatedInventoryResponse>(
    `/api/dashboard/inventory/?limit=${limit}&offset=${offset}`,
    {
      method: "GET",
    },
  );
}

export function getActivity(limit = 20): Promise<ActivityResponse> {
  return apiFetch<ActivityResponse>(
    `/api/dashboard/activity/?limit=${limit}`,
    {
      method: "GET",
    },
  );
}

