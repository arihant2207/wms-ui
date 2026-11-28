import { useEffect, useState } from "react";
import { ApiError } from "../api/client";
import { unloadLocation } from "../api/warehouse";
import type { WarehouseLocation } from "../types/warehouse";

interface CellDetailPanelProps {
  selectedLocation: WarehouseLocation | null;
  canManageStock: boolean;
  onOpenLoadDialog: (locationCode: string) => void;
  onRefreshMap: () => Promise<void>;
  onOperationSuccess: (message: string) => void;
}

export function CellDetailPanel({
  selectedLocation,
  canManageStock,
  onOpenLoadDialog,
  onRefreshMap,
  onOperationSuccess,
}: CellDetailPanelProps) {
  const [panelError, setPanelError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmingUnload, setConfirmingUnload] = useState(false);

  const selectedCode = selectedLocation?.code ?? null;
  const selectedState = selectedLocation?.state ?? null;

  useEffect(() => {
    setPanelError(null);
    setConfirmingUnload(false);
  }, [selectedCode, selectedState]);

  if (!selectedLocation) {
    return (
      <aside className="card detail-panel" aria-labelledby="panel-heading">
        <h2 id="panel-heading" className="section-title">
          Location Details
        </h2>
        <p className="muted-text">
          {canManageStock
            ? "Select a storage cell on the warehouse map to inspect details, load a pallet, or unload an occupied pallet."
            : "Select a storage cell on the warehouse map to inspect its details."}
        </p>
      </aside>
    );
  }

  const handleUnloadConfirm = async () => {
    setPanelError(null);
    setIsSubmitting(true);
    try {
      const response = await unloadLocation(selectedLocation.code);
      setConfirmingUnload(false);
      await onRefreshMap();
      onOperationSuccess(
        `Unloaded pallet ${response.pallet.pallet_number} from ${response.location.code}.`,
      );
    } catch (error) {
      if (error instanceof ApiError) {
        setPanelError(error.message);
        if (error.status === 409 && error.code === "location_empty") {
          setConfirmingUnload(false);
          await onRefreshMap();
        }
      } else {
        setPanelError(
          "Network error while unloading pallet. Please try again.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <aside className="card detail-panel" aria-labelledby="panel-heading">
      <div className="panel-header">
        <h2 id="panel-heading" className="section-title">
          Location {selectedLocation.code}
        </h2>
        <span
          className={`state-pill state-pill--${selectedLocation.state}`}
        >
          {selectedLocation.state === "occupied" ? "Occupied" : "Free"}
        </span>
      </div>

      {panelError && (
        <div className="alert-error" role="alert">
          {panelError}
        </div>
      )}

      {selectedLocation.state === "free" && (
        <div>
          <p className="panel-description">
            {canManageStock
              ? `Storage location ${selectedLocation.code} is free.`
              : `Storage location ${selectedLocation.code} is currently free.`}
          </p>
          {canManageStock && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onOpenLoadDialog(selectedLocation.code)}
            >
              Load pallet into {selectedLocation.code}
            </button>
          )}
        </div>
      )}

      {selectedLocation.state === "occupied" && selectedLocation.pallet && (
        <div>
          <dl className="pallet-details">
            <div className="detail-row">
              <dt>Pallet number</dt>
              <dd>{selectedLocation.pallet.pallet_number}</dd>
            </div>
            <div className="detail-row">
              <dt>Barcode</dt>
              <dd>{selectedLocation.pallet.barcode}</dd>
            </div>
            <div className="detail-row">
              <dt>Product name</dt>
              <dd>{selectedLocation.pallet.product_name}</dd>
            </div>
            <div className="detail-row">
              <dt>Quantity</dt>
              <dd>{selectedLocation.pallet.quantity.toLocaleString()}</dd>
            </div>
            <div className="detail-row">
              <dt>Loaded at</dt>
              <dd>
                {new Date(selectedLocation.pallet.loaded_at).toLocaleString()}
              </dd>
            </div>
          </dl>

          {canManageStock &&
            (!confirmingUnload ? (
              <button
                type="button"
                className="btn btn-danger"
                disabled={isSubmitting}
                onClick={() => {
                  setPanelError(null);
                  setConfirmingUnload(true);
                }}
              >
                Unload pallet
              </button>
            ) : (
              <div
                className="confirm-dialog"
                role="dialog"
                aria-labelledby="unload-confirm-title"
              >
                <p id="unload-confirm-title" className="confirm-text">
                  Unload pallet{" "}
                  <strong>{selectedLocation.pallet.pallet_number}</strong> from{" "}
                  <strong>{selectedLocation.code}</strong>?
                </p>
                <div className="confirm-actions">
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={isSubmitting}
                    onClick={handleUnloadConfirm}
                  >
                    {isSubmitting ? "Unloading..." : "Confirm unload"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={isSubmitting}
                    onClick={() => setConfirmingUnload(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}
    </aside>
  );
}
