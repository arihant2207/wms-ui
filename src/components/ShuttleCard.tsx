import type { ShuttleStatus } from "../types/warehouse";

interface ShuttleCardProps {
  shuttle: ShuttleStatus | null;
  error: string | null;
}

export function ShuttleCard({ shuttle, error }: ShuttleCardProps) {
  return (
    <section className="card shuttle-card" aria-labelledby="shuttle-heading">
      <div className="shuttle-header">
        <h2 id="shuttle-heading" className="section-title">
          Shuttle Status
        </h2>
        {shuttle && (
          <span className="shuttle-id">{shuttle.identifier}</span>
        )}
      </div>

      {error && !shuttle ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : shuttle ? (
        <div className="shuttle-metrics">
          <div className="shuttle-stat">
            <span className="shuttle-stat-label">Status</span>
            <span className="shuttle-status-badge">{shuttle.status}</span>
          </div>

          <div className="shuttle-stat shuttle-battery">
            <div className="shuttle-battery-row">
              <span className="shuttle-stat-label">Battery</span>
              <span className="shuttle-battery-value">
                {shuttle.battery_percent}%
              </span>
            </div>
            <div
              className="battery-bar"
              role="progressbar"
              aria-label="Shuttle battery"
              aria-valuenow={shuttle.battery_percent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="battery-bar-fill"
                style={{
                  width: `${Math.max(0, Math.min(100, shuttle.battery_percent))}%`,
                }}
              />
            </div>
          </div>
        </div>
      ) : (
        <p className="muted-text">Shuttle status unavailable.</p>
      )}
    </section>
  );
}

