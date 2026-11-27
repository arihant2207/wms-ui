export type LocationState = "transfer" | "free" | "occupied";

export interface PalletSummary {
  id: number;
  pallet_number: string;
  barcode: string;
  product_name: string;
  quantity: number;
  loaded_at: string;
}

export interface WarehouseLocation {
  code: string;
  row: number;
  col: number;
  is_transfer_point: boolean;
  state: LocationState;
  pallet: PalletSummary | null;
}

export interface LocationsResponse {
  server_time: string;
  locations: WarehouseLocation[];
}

export interface ShuttleStatus {
  identifier: string;
  status: string;
  battery_percent: number;
}

export interface LoadPalletPayload {
  pallet_number: string;
  barcode: string;
  product_name: string;
  quantity: number;
  location_code: string;
}

export interface StockOperationResponse {
  pallet: PalletSummary & {
    status: string;
    unloaded_at: string | null;
  };
  location: {
    code: string;
    row: number;
    col: number;
    is_transfer_point: boolean;
  };
}

