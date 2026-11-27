import type { WarehouseLocation } from "../types/warehouse";

interface WarehouseGridProps {
  locations: WarehouseLocation[];
  selectedCode: string | null;
  onSelect: (code: string) => void;
}

function getCellAriaLabel(location: WarehouseLocation): string {
  if (location.is_transfer_point || location.state === "transfer") {
    return `${location.code}, transfer point`;
  }
  if (location.state === "occupied" && location.pallet) {
    return `${location.code}, occupied, pallet ${location.pallet.pallet_number}`;
  }
  return `${location.code}, free`;
}

export function WarehouseGrid({
  locations,
  selectedCode,
  onSelect,
}: WarehouseGridProps) {
  return (
    <section className="card" aria-labelledby="map-heading">
      <div className="map-header">
        <h2 id="map-heading" className="section-title">
          Warehouse Map (5×5)
        </h2>

        <ul className="map-legend" aria-label="Map legend">
          <li className="legend-item">
            <span className="legend-swatch legend-swatch--transfer" aria-hidden="true">
              ⇄
            </span>
            <span>Transfer point</span>
          </li>
          <li className="legend-item">
            <span className="legend-swatch legend-swatch--free" aria-hidden="true">
              ○
            </span>
            <span>Free</span>
          </li>
          <li className="legend-item">
            <span className="legend-swatch legend-swatch--occupied" aria-hidden="true">
              ■
            </span>
            <span>Occupied</span>
          </li>
        </ul>
      </div>

      <div className="warehouse-grid" role="group" aria-label="Warehouse locations">
        {locations.map((location) => {
          const isTransfer =
            location.is_transfer_point || location.state === "transfer";
          const isOccupied = location.state === "occupied" && location.pallet;
          const isSelected = selectedCode === location.code;

          return (
            <button
              key={location.code}
              type="button"
              disabled={isTransfer}
              aria-label={getCellAriaLabel(location)}
              aria-pressed={isTransfer ? undefined : isSelected}
              onClick={() => {
                if (!isTransfer) {
                  onSelect(location.code);
                }
              }}
              className={[
                "grid-cell",
                isTransfer
                  ? "grid-cell--transfer"
                  : isOccupied
                    ? "grid-cell--occupied"
                    : "grid-cell--free",
                isSelected ? "grid-cell--selected" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <span className="cell-top">
                <span className="cell-code">{location.code}</span>
                <span className="cell-state-tag">
                  <span aria-hidden="true">
                    {isTransfer ? "⇄" : isOccupied ? "■" : "○"}
                  </span>{" "}
                  {isTransfer
                    ? "Transfer point"
                    : isOccupied
                      ? "Occupied"
                      : "Free"}
                </span>
              </span>

              {isOccupied && location.pallet && (
                <span className="cell-pallet-info">
                  <span className="cell-pallet-number">
                    {location.pallet.pallet_number}
                  </span>
                  <span
                    className="cell-product-name"
                    title={location.pallet.product_name}
                  >
                    {location.pallet.product_name}
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

