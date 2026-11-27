import { useState } from "react";
import type { OccupancyBasis, OccupancyHistoryPoint } from "../types/dashboard";

interface OccupancyChartProps {
  history: OccupancyHistoryPoint[];
  definition: string;
}

function formatBasis(basis: OccupancyBasis): string {
  return basis === "live" ? "live" : "end of day";
}

export function OccupancyChart({ history, definition }: OccupancyChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(true);

  const width = 640;
  const height = 240;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxY = Math.max(
    24,
    ...history.map((point) => point.occupied + point.free),
  );
  const yTicks = [0, Math.round(maxY / 2), maxY];

  const coords = history.map((point, idx) => {
    const x =
      history.length <= 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (history.length - 1)) * plotW;
    const y = padTop + plotH - (point.occupied / maxY) * plotH;
    return { x, y, point };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const activeItem = activeIndex !== null ? coords[activeIndex] ?? null : null;

  return (
    <div className="chart-container">
      <div className="chart-toolbar">
        <div className="chart-legend" aria-label="Chart legend">
          <span className="legend-item">
            <span aria-hidden="true">●</span> End of day
          </span>
          <span className="legend-item">
            <span aria-hidden="true">◆</span> Live (today)
          </span>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          aria-expanded={showTable}
          onClick={() => setShowTable((prev) => !prev)}
        >
          {showTable ? "Hide data table" : "Show data table"}
        </button>
      </div>

      <div className="chart-svg-wrap">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="occupancy-svg"
          role="img"
          aria-label="7-day warehouse occupancy line chart"
        >
          {/* Y-axis gridlines and labels */}
          {yTicks.map((tick) => {
            const y = padTop + plotH - (tick / maxY) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e5e7eb"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#4b5563"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line
            x1={padLeft}
            y1={padTop}
            x2={padLeft}
            y2={padTop + plotH}
            stroke="#9ca3af"
          />
          <line
            x1={padLeft}
            y1={padTop + plotH}
            x2={width - padRight}
            y2={padTop + plotH}
            stroke="#9ca3af"
          />

          {/* Y-axis label */}
          <text
            x={14}
            y={padTop + plotH / 2}
            textAnchor="middle"
            fontSize="11"
            fill="#4b5563"
            transform={`rotate(-90 14 ${padTop + plotH / 2})`}
          >
            Occupied locations
          </text>

          {/* Line */}
          {coords.length > 1 && (
            <polyline
              fill="none"
              stroke="#1d4ed8"
              strokeWidth="2.5"
              points={polylinePoints}
            />
          )}

          {/* Points & X-axis labels */}
          {coords.map(({ x, y, point }, idx) => {
            const isLive = point.basis === "live";
            const label = `${point.date}: ${point.occupied} occupied, ${point.free} free (${formatBasis(point.basis)})`;
            return (
              <g key={point.date}>
                <text
                  x={x}
                  y={padTop + plotH + 18}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#4b5563"
                >
                  {point.date.slice(5)}
                </text>

                {isLive ? (
                  <g
                    tabIndex={0}
                    role="button"
                    aria-label={label}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseLeave={() => setActiveIndex(null)}
                    onFocus={() => setActiveIndex(idx)}
                    onBlur={() => setActiveIndex(null)}
                    className="chart-point"
                  >
                    <polygon
                      points={`${x},${y - 7} ${x + 7},${y} ${x},${y + 7} ${x - 7},${y}`}
                      fill="#ffffff"
                      stroke="#1d4ed8"
                      strokeWidth="2.5"
                    />
                    <text
                      x={x}
                      y={y - 12}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="#1d4ed8"
                    >
                      live
                    </text>
                  </g>
                ) : (
                  <circle
                    cx={x}
                    cy={y}
                    r={5}
                    fill="#1d4ed8"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    tabIndex={0}
                    role="button"
                    aria-label={label}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseLeave={() => setActiveIndex(null)}
                    onFocus={() => setActiveIndex(idx)}
                    onBlur={() => setActiveIndex(null)}
                    className="chart-point"
                  />
                )}
              </g>
            );
          })}

          {/* X-axis label */}
          <text
            x={padLeft + plotW / 2}
            y={height - 4}
            textAnchor="middle"
            fontSize="11"
            fill="#4b5563"
          >
            Date (Asia/Kolkata)
          </text>
        </svg>
      </div>

      <div className="chart-hover-readout" aria-live="polite">
        {activeItem ? (
          <span>
            <strong>{activeItem.point.date}</strong>:{" "}
            {activeItem.point.occupied} occupied, {activeItem.point.free} free (
            {formatBasis(activeItem.point.basis)})
          </span>
        ) : (
          <span className="muted-text">
            Hover or focus a point on the chart to inspect daily values.
          </span>
        )}
      </div>

      {showTable && (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Occupied</th>
                <th scope="col">Free</th>
                <th scope="col">Basis</th>
              </tr>
            </thead>
            <tbody>
              {history.map((point) => (
                <tr key={point.date}>
                  <td>{point.date}</td>
                  <td>{point.occupied}</td>
                  <td>{point.free}</td>
                  <td>{formatBasis(point.basis)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="chart-definition">{definition}</p>
    </div>
  );
}

