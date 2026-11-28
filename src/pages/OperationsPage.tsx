import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import { getLocations, getShuttle } from "../api/warehouse";
import { useAuth } from "../auth/AuthContext";
import { CellDetailPanel } from "../components/CellDetailPanel";
import { LoadPalletDialog } from "../components/LoadPalletDialog";
import { ShuttleCard } from "../components/ShuttleCard";
import { WarehouseGrid } from "../components/WarehouseGrid";
import type { ShuttleStatus, WarehouseLocation } from "../types/warehouse";

const POLL_INTERVAL_MS = 3_000;

export function OperationsPage() {
  const { user } = useAuth();
  const canManageStock =
    user?.role === "technician" || user?.role === "admin";

  const [locations, setLocations] = useState<WarehouseLocation[]>([]);
  const [serverTime, setServerTime] = useState<string | null>(null);
  const [shuttle, setShuttle] = useState<ShuttleStatus | null>(null);
  const [shuttleError, setShuttleError] = useState<string | null>(null);

  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [isLoadDialogOpen, setIsLoadDialogOpen] = useState(false);
  const [loadInitialCode, setLoadInitialCode] = useState<string | undefined>(
    undefined,
  );
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const isMapRequestInFlightRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchMapData = useCallback(async () => {
    if (isMapRequestInFlightRef.current) {
      return;
    }
    isMapRequestInFlightRef.current = true;
    try {
      const data = await getLocations();
      if (!isMountedRef.current) return;
      setLocations(data.locations);
      setServerTime(data.server_time);
    } finally {
      isMapRequestInFlightRef.current = false;
    }
  }, []);

  const fetchShuttleData = useCallback(async () => {
    try {
      const data = await getShuttle();
      if (!isMountedRef.current) return;
      setShuttle(data);
      setShuttleError(null);
    } catch (error) {
      if (!isMountedRef.current) return;
      setShuttleError(
        error instanceof ApiError
          ? error.message
          : "Unable to load shuttle status.",
      );
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    setIsInitialLoading(true);
    setInitialError(null);
    try {
      const [locationsData] = await Promise.all([
        getLocations(),
        fetchShuttleData(),
      ]);
      if (!isMountedRef.current) return;
      setLocations(locationsData.locations);
      setServerTime(locationsData.server_time);
    } catch (error) {
      if (!isMountedRef.current) return;
      setInitialError(
        error instanceof ApiError
          ? error.message
          : "Unable to load warehouse map. Please check your connection and retry.",
      );
    } finally {
      if (isMountedRef.current) {
        setIsInitialLoading(false);
      }
    }
  }, [fetchShuttleData]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    const poll = () => {
      if (document.visibilityState === "hidden") {
        return;
      }
      void fetchMapData().catch(() => {
        // Keep last known map state on transient background poll failure
      });
    };

    const intervalId = window.setInterval(poll, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        poll();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchMapData]);

  const handleSelectCell = (code: string) => {
    setSelectedCode(code);
    setSuccessMessage(null);
  };

  const handleOpenLoadDialog = (locationCode?: string) => {
    setLoadInitialCode(locationCode);
    setIsLoadDialogOpen(true);
    setSuccessMessage(null);
  };

  const selectedLocation =
    locations.find((loc) => loc.code === selectedCode) ?? null;

  if (isInitialLoading) {
    return (
      <section className="card" role="status" aria-live="polite">
        <h1 className="card-title">Warehouse Operations</h1>
        <p className="muted-text">Loading warehouse map and shuttle status...</p>
      </section>
    );
  }

  if (initialError && locations.length === 0) {
    return (
      <section className="card" aria-labelledby="operations-error-heading">
        <h1 id="operations-error-heading" className="card-title">
          Warehouse Operations
        </h1>
        <div className="alert-error" role="alert">
          {initialError}
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void loadInitialData()}
        >
          Retry
        </button>
      </section>
    );
  }

  if (locations.length === 0) {
    return (
      <section className="card" aria-labelledby="operations-empty-heading">
        <h1 id="operations-empty-heading" className="card-title">
          Warehouse Operations
        </h1>
        <p className="muted-text">No warehouse locations were returned.</p>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void loadInitialData()}
        >
          Retry
        </button>
      </section>
    );
  }

  return (
    <div className="operations-page">
      <div className="operations-top">
        <div>
          <h1 className="page-title">Warehouse Operations</h1>
          {serverTime && (
            <p className="last-updated">
              Last updated: {new Date(serverTime).toLocaleString()}
            </p>
          )}
        </div>

        {canManageStock && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              handleOpenLoadDialog(
                selectedLocation?.state === "free"
                  ? selectedLocation.code
                  : undefined,
              )
            }
          >
            Load pallet
          </button>
        )}
      </div>

      {successMessage && (
        <div className="alert-success" role="status" aria-live="polite">
          <span>{successMessage}</span>
          <button
            type="button"
            className="btn-dismiss"
            aria-label="Dismiss notification"
            onClick={() => setSuccessMessage(null)}
          >
            ×
          </button>
        </div>
      )}

      <ShuttleCard shuttle={shuttle} error={shuttleError} />

      <div className="operations-layout">
        <WarehouseGrid
          locations={locations}
          selectedCode={selectedCode}
          onSelect={handleSelectCell}
        />

        <CellDetailPanel
          selectedLocation={selectedLocation}
          canManageStock={canManageStock}
          onOpenLoadDialog={handleOpenLoadDialog}
          onRefreshMap={fetchMapData}
          onOperationSuccess={(msg) => setSuccessMessage(msg)}
        />
      </div>

      {canManageStock && (
        <LoadPalletDialog
          isOpen={isLoadDialogOpen}
          locations={locations}
          initialLocationCode={loadInitialCode}
          onClose={() => setIsLoadDialogOpen(false)}
          onRefreshMap={fetchMapData}
          onOperationSuccess={(msg) => setSuccessMessage(msg)}
        />
      )}
    </div>
  );
}
