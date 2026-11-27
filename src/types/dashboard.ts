export interface DashboardSummary {
  storage_locations: number;
  occupied: number;
  free: number;
  in_stock_pallets: number;
  total_quantity_in_stock: number;
  generated_at: string;
}

export type OccupancyBasis = "end_of_day" | "live";

export interface OccupancyHistoryPoint {
  date: string;
  occupied: number;
  free: number;
  basis: OccupancyBasis;
}

export interface OccupancyHistoryResponse {
  definition: string;
  history: OccupancyHistoryPoint[];
}

export interface InventoryPallet {
  id: number;
  pallet_number: string;
  barcode: string;
  product_name: string;
  quantity: number;
  location: string;
  loaded_at: string;
  loaded_by: string;
}

export interface PaginatedInventoryResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: InventoryPallet[];
}

export interface ActivityMovement {
  id: number;
  type: "load" | "unload";
  pallet_number: string;
  location: string;
  performed_by: string;
  timestamp: string;
}

export interface ActivityResponse {
  results: ActivityMovement[];
}

