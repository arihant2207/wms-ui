import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../api/client";
import { getShuttle } from "../api/warehouse";
import { ShuttleCard } from "../components/ShuttleCard";
import type { ShuttleStatus } from "../types/warehouse";

export function ShuttlePage() {
  const [shuttle, setShuttle] = useState<ShuttleStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadShuttle = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getShuttle();
      setShuttle(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to load shuttle status.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShuttle();
  }, [loadShuttle]);

  return (
    <div className="shuttle-page">
      <div className="operations-top">
        <h1 className="page-title">Shuttle Status</h1>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={isLoading}
          onClick={() => void loadShuttle()}
        >
          {isLoading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {isLoading && !shuttle ? (
        <section className="card" role="status" aria-live="polite">
          <p className="muted-text">Loading shuttle status...</p>
        </section>
      ) : (
        <ShuttleCard shuttle={shuttle} error={error} />
      )}
    </div>
  );
}

