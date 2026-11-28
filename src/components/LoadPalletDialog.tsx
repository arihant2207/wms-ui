import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ApiError } from "../api/client";
import { loadPallet } from "../api/warehouse";
import type { WarehouseLocation } from "../types/warehouse";

interface LoadPalletDialogProps {
  isOpen: boolean;
  locations: WarehouseLocation[];
  initialLocationCode?: string;
  onClose: () => void;
  onRefreshMap: () => Promise<void>;
  onOperationSuccess: (message: string) => void;
}

const MAX_PALLET_NUMBER_LEN = 50;
const MAX_BARCODE_LEN = 64;
const MAX_PRODUCT_NAME_LEN = 120;
const MIN_QUANTITY = 1;
const MAX_QUANTITY = 1_000_000;

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "a[href]",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function LoadPalletDialog({
  isOpen,
  locations,
  initialLocationCode,
  onClose,
  onRefreshMap,
  onOperationSuccess,
}: LoadPalletDialogProps) {
  const [locationCode, setLocationCode] = useState("");
  const [palletNumber, setPalletNumber] = useState("");
  const [barcode, setBarcode] = useState("");
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState("");

  const [dialogError, setDialogError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const freeStorageLocations = locations.filter(
    (loc) => !loc.is_transfer_point && loc.state === "free",
  );

  // Initialize form state only when the dialog opens, never on background poll updates.
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const isInitialFree = freeStorageLocations.some(
        (loc) => loc.code === initialLocationCode,
      );
      setLocationCode(isInitialFree && initialLocationCode ? initialLocationCode : "");
      setPalletNumber("");
      setBarcode("");
      setProductName("");
      setQuantity("");
      setDialogError(null);
      setFieldErrors({});
      setIsSubmitting(false);

      requestAnimationFrame(() => {
        const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
          FOCUSABLE_SELECTOR,
        );
        focusables?.[0]?.focus();
      });
    } else if (!isOpen && wasOpenRef.current) {
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialLocationCode, freeStorageLocations]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab" || !dialogRef.current) {
      return;
    }
    const focusables = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    );
    if (focusables.length === 0) {
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  };

  const validateForm = (): { valid: boolean; parsedQuantity: number } => {
    const errors: Record<string, string[]> = {};
    const trimmedLocation = locationCode.trim();
    const trimmedPallet = palletNumber.trim();
    const trimmedBarcode = barcode.trim();
    const trimmedProduct = productName.trim();
    const trimmedQty = quantity.trim();

    if (!trimmedLocation) {
      errors.location_code = ["Destination location is required."];
    }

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
      setDialogError("Please fix the highlighted fields.");
      return { valid: false, parsedQuantity: 0 };
    }

    return { valid: true, parsedQuantity };
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDialogError(null);
    setFieldErrors({});

    const { valid, parsedQuantity } = validateForm();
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
        location_code: locationCode.trim(),
      });

      await onRefreshMap();
      onOperationSuccess(
        `Loaded pallet ${response.pallet.pallet_number} into ${response.location.code}.`,
      );
      onClose();
    } catch (error) {
      if (error instanceof ApiError) {
        setDialogError(error.message);
        setFieldErrors(error.fields);
        if (error.status === 409 && error.code === "location_occupied") {
          await onRefreshMap();
        }
      } else {
        setDialogError("Network error while loading pallet. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const locationError = fieldErrors.location_code?.[0];
  const palletNumberError = fieldErrors.pallet_number?.[0];
  const barcodeError = fieldErrors.barcode?.[0];
  const productNameError = fieldErrors.product_name?.[0];
  const quantityError = fieldErrors.quantity?.[0];

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="card modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="load-dialog-title"
        onKeyDown={handleDialogKeyDown}
      >
        <div className="modal-header">
          <h2 id="load-dialog-title" className="section-title">
            Load Pallet
          </h2>
          <button
            type="button"
            className="btn-dismiss"
            aria-label="Close load pallet dialog"
            disabled={isSubmitting}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {dialogError && (
          <div className="alert-error" role="alert">
            {dialogError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="load-location_code">
              Destination location
            </label>
            <select
              id="load-location_code"
              name="location_code"
              className="form-input"
              value={locationCode}
              onChange={(e) => setLocationCode(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(locationError)}
              aria-describedby={locationError ? "load-location_code-error" : undefined}
            >
              <option value="">Select a free storage location</option>
              {freeStorageLocations.map((loc) => (
                <option key={loc.code} value={loc.code}>
                  {loc.code}
                </option>
              ))}
            </select>
            {locationError && (
              <p id="load-location_code-error" className="field-error" role="alert">
                {locationError}
              </p>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="load-pallet_number">
              Pallet number
            </label>
            <input
              id="load-pallet_number"
              name="pallet_number"
              type="text"
              className="form-input"
              value={palletNumber}
              onChange={(e) => setPalletNumber(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(palletNumberError)}
              aria-describedby={
                palletNumberError ? "load-pallet_number-error" : undefined
              }
            />
            {palletNumberError && (
              <p id="load-pallet_number-error" className="field-error" role="alert">
                {palletNumberError}
              </p>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="load-barcode">
              Barcode
            </label>
            <input
              id="load-barcode"
              name="barcode"
              type="text"
              className="form-input"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(barcodeError)}
              aria-describedby={barcodeError ? "load-barcode-error" : undefined}
            />
            {barcodeError && (
              <p id="load-barcode-error" className="field-error" role="alert">
                {barcodeError}
              </p>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="load-product_name">
              Product name
            </label>
            <input
              id="load-product_name"
              name="product_name"
              type="text"
              className="form-input"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              disabled={isSubmitting}
              aria-invalid={Boolean(productNameError)}
              aria-describedby={
                productNameError ? "load-product_name-error" : undefined
              }
            />
            {productNameError && (
              <p id="load-product_name-error" className="field-error" role="alert">
                {productNameError}
              </p>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="load-quantity">
              Quantity
            </label>
            <input
              id="load-quantity"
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
              aria-describedby={quantityError ? "load-quantity-error" : undefined}
            />
            {quantityError && (
              <p id="load-quantity-error" className="field-error" role="alert">
                {quantityError}
              </p>
            )}
          </div>

          <div className="modal-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Loading pallet..." : "Load pallet"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

