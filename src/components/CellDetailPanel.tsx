import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../api/client";
import { loadPallet, unloadLocation } from "../api/warehouse";
import type { WarehouseLocation } from "../types/warehouse";

interface CellDetailPanelProps {
  selectedLocation: WarehouseLocation | null;
  onRefreshMap: () => Promise<void>;
  onOperationSuccess: (message: string) => void;
}

const MAX_PALLET_NUMBER_LEN = 50;
const MAX_BARCODE_LEN = 64;
const MAX_PRODUCT_NAME_LEN = 120;
const MIN_QUANTITY = 1;
const MAX_QUANTITY = 1_000_000;

export function CellDetailPanel({
  selectedLocation,
  onRefreshMap,
  onOperationSuccess,
}: CellDetailPanelProps) {
  const [palletNumber, setPalletNumber] = useState("");
  const [barcode, setBarcode] = useState("");
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState("");

  const [panelError, setPanelError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmingUnload, setConfirmingUnload] = useState(false);

  const selectedCode = selectedLocation?.code ?? null;
  const selectedState = selectedLocation?.state ?? null;

  useEffect(() => {
    setPanelError(null);
    setFieldErrors({});
    setConfirmingUnload(false);
    setPalletNumber("");
    setBarcode("");
    setProductName("");
    setQuantity("");
  }, [selectedCode, selectedState]);

  if (!selectedLocation) {
    return (
      <aside className="card detail-panel" aria-labelledby="panel-heading">
        <h2 id="panel-heading" className="section-title">
          Location Details
        </h2>
        <p className="muted-text">
          Select a storage cell on the warehouse map to load a new pallet or
          inspect and unload an occupied pallet.
        </p>
      </aside>
    );
  }

  const validateLoadForm = (): {
    valid: boolean;
    parsedQuantity: number;
  } => {
    const errors: Record<string, string[]> = {};
    const trimmedPallet = palletNumber.trim();
    const trimmedBarcode = barcode.trim();
    const trimmedProduct = productName.trim();
    const trimmedQty = quantity.trim();

    if (!trimmedPallet) {
      errors.pallet_number = ["Pallet number is required."];
    } else if (trimmedPallet.length > MAX_PALLET_NUMBER_LEN) {
      errors.pallet_number = [
        `Pallet number must be at most ${MAX_PALLET_NUMBER_LEN} characters.`,
      ];
    }

    if (!trimmedBarcode) {
      errors.barcode = ["Barcode is required."];
    } else if (trimmedBarcode.length > MAX_BARCODE_LEN) {
      errors.barcode = [
        `Barcode must be at most ${MAX_BARCODE_LEN} characters.`,
      ];
    }

    if (!trimmedProduct) {
      errors.product_name = ["Product name is required."];
    } else if (trimmedProduct.length > MAX_PRODUCT_NAME_LEN) {
      errors.product_name = [
        `Product name must be at most ${MAX_PRODUCT_NAME_LEN} characters.`,
      ];
    }

    const parsedQuantity = Number(trimmedQty);
    if (
      !trimmedQty ||
      !Number.isInteger(parsedQuantity) ||
      parsedQuantity < MIN_QUANTITY ||
      parsedQuantity > MAX_QUANTITY
    ) {
      errors.quantity = [
        `Quantity must be a whole number between ${MIN_QUANTITY} and ${MAX_QUANTITY.toLocaleString("en-US")}.`,
      ];
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setPanelError("Please fix the highlighted fields.");
      return { valid: false, parsedQuantity: 0 };
    }

    return { valid: true, parsedQuantity };
  };

  const handleLoadSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPanelError(null);
    setFieldErrors({});

    const { valid, parsedQuantity } = validateLoadForm();
    if (!valid) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await loadPallet({
        pallet_number: palletNumber.trim(),
        barcode: barcode.trim(),
        product_name: productName.trim(),
        quantity: parsedQuantity,
        location_code: selectedLocation.code,
      });

      await onRefreshMap();
      onOperationSuccess(
        `Loaded pallet ${response.pallet.pallet_number} into ${response.location.code}.`,
      );
    } catch (error) {
      if (error instanceof ApiError) {
        setPanelError(error.message);
        setFieldErrors(error.fields);
        if (error.status === 409 && error.code === "location_occupied") {
          await onRefreshMap();
        }
      } else {
        setPanelError("Network error while loading pallet. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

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

  const palletNumberError = fieldErrors.pallet_number?.[0];
  const barcodeError = fieldErrors.barcode?.[0];
  const productNameError = fieldErrors.product_name?.[0];
  const quantityError = fieldErrors.quantity?.[0];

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
        <form onSubmit={handleLoadSubmit} noValidate>
          <p className="panel-description">
            Load a new pallet into storage location {selectedLocation.code}.
          </p>

          <div className="form-group">
            <label className="form-label" htmlFor="pallet_number">
              Pallet number
            </label>
            <input
              id="pallet_number"
              name="pallet_number"
              type="text"
              className="form-input"
              value={palletNumber}
              onChange={(e) => setPalletNumber(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(palletNumberError)}
              aria-describedby={
                palletNumberError ? "pallet_number-error" : undefined
              }
            />
            {palletNumberError && (
              <p id="pallet_number-error" className="field-error" role="alert">
                {palletNumberError}
              </p>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="barcode">
              Barcode
            </label>
            <input
              id="barcode"
              name="barcode"
              type="text"
              className="form-input"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(barcodeError)}
              aria-describedby={barcodeError ? "barcode-error" : undefined}
            />
            {barcodeError && (
              <p id="barcode-error" className="field-error" role="alert">
                {barcodeError}
              </p>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="product_name">
              Product name
            </label>
            <input
              id="product_name"
              name="product_name"
              type="text"
              className="form-input"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(productNameError)}
              aria-describedby={
                productNameError ? "product_name-error" : undefined
              }
            />
            {productNameError && (
              <p id="product_name-error" className="field-error" role="alert">
                {productNameError}
              </p>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="quantity">
              Quantity
            </label>
            <input
              id="quantity"
              name="quantity"
              type="number"
              inputMode="numeric"
              min={MIN_QUANTITY}
              max={MAX_QUANTITY}
              step={1}
              className="form-input"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(quantityError)}
              aria-describedby={quantityError ? "quantity-error" : undefined}
            />
            {quantityError && (
              <p id="quantity-error" className="field-error" role="alert">
                {quantityError}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Loading pallet..." : "Load pallet"}
          </button>
        </form>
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

          {!confirmingUnload ? (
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
          )}
        </div>
      )}
    </aside>
  );
}
