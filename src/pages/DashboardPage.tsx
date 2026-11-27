import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import {
  getActivity,
  getDashboardSummary,
  getInventory,
  getOccupancyHistory,
} from "../api/dashboard";
import { OccupancyChart } from "../components/OccupancyChart";
import type {
  ActivityMovement,
  DashboardSummary,
  OccupancyHistoryResponse,
  PaginatedInventoryResponse,
} from "../types/dashboard";

const POLL_INTERVAL_MS = 30_000;
const INVENTORY_PAGE_SIZE = 50;
const ACTIVITY_LIMIT = 20;

interface SectionState<T> {
  data: T | null;
  isLoading: boolean;
  error: string | null;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function DashboardPage() {
  const [summary, setSummary] = useState<SectionState<DashboardSummary>>({
    data: null,
    isLoading: true,
    error: null,
  });
  const [history, setHistory] = useState<
    SectionState<OccupancyHistoryResponse>
  >({
    data: null,
    isLoading: true,
    error: null,
  });
  const [inventory, setInventory] = useState<
    SectionState<PaginatedInventoryResponse>
  >({
    data: null,
    isLoading: true,
    error: null,
  });
  const [activity, setActivity] = useState<SectionState<ActivityMovement[]>>({
    data: null,
    isLoading: true,
    error: null,
  });

  const [inventoryOffset, setInventoryOffset] = useState(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadSummary = useCallback(async (showLoading = false) => {
    if (showLoading) {
      setSummary((prev) => ({ ...prev, isLoading: true, error: null }));
    }
    try {
      const data = await getDashboardSummary();
      if (!isMountedRef.current) return;
      setSummary({ data, isLoading: false, error: null });
    } catch (error) {
      if (!isMountedRef.current) return;
      setSummary((prev) => ({
        data: prev.data,
        isLoading: false,
        error: getErrorMessage(error, "Unable to load summary metrics."),
      }));
    }
  }, []);

  const loadHistory = useCallback(async (showLoading = false) => {
    if (showLoading) {
      setHistory((prev) => ({ ...prev, isLoading: true, error: null }));
    }
    try {
      const data = await getOccupancyHistory(7);
      if (!isMountedRef.current) return;
      setHistory({ data, isLoading: false, error: null });
    } catch (error) {
      if (!isMountedRef.current) return;
      setHistory((prev) => ({
        data: prev.data,
        isLoading: false,
        error: getErrorMessage(error, "Unable to load occupancy history."),
      }));
    }
  }, []);

  const loadInventory = useCallback(
    async (offset: number, showLoading = false) => {
      if (showLoading) {
        setInventory((prev) => ({ ...prev, isLoading: true, error: null }));
      }
      try {
        const data = await getInventory(INVENTORY_PAGE_SIZE, offset);
        if (!isMountedRef.current) return;
        setInventory({ data, isLoading: false, error: null });
      } catch (error) {
        if (!isMountedRef.current) return;
        setInventory((prev) => ({
          data: prev.data,
          isLoading: false,
          error: getErrorMessage(error, "Unable to load current inventory."),
        }));
      }
    },
    [],
  );

  const loadActivity = useCallback(async (showLoading = false) => {
    if (showLoading) {
      setActivity((prev) => ({ ...prev, isLoading: true, error: null }));
    }
    try {
      const data = await getActivity(ACTIVITY_LIMIT);
      if (!isMountedRef.current) return;
      setActivity({ data: data.results, isLoading: false, error: null });
    } catch (error) {
      if (!isMountedRef.current) return;
      setActivity((prev) => ({
        data: prev.data,
        isLoading: false,
        error: getErrorMessage(error, "Unable to load recent activity."),
      }));
    }
  }, []);

  useEffect(() => {
    void loadSummary(true);
    void loadHistory(true);
    void loadActivity(true);
  }, [loadSummary, loadHistory, loadActivity]);

  useEffect(() => {
    void loadInventory(inventoryOffset, true);
  }, [inventoryOffset, loadInventory]);

  useEffect(() => {
    const poll = () => {
      if (document.visibilityState === "hidden") {
        return;
      }
      void loadSummary(false);
      void loadHistory(false);
      void loadInventory(inventoryOffset, false);
      void loadActivity(false);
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
  }, [loadSummary, loadHistory, loadInventory, loadActivity, inventoryOffset]);

  const invData = inventory.data;
  const totalCount = invData?.count ?? 0;
  const pageResults = invData?.results ?? [];
  const startItem = totalCount === 0 ? 0 : inventoryOffset + 1;
  const endItem = Math.min(inventoryOffset + pageResults.length, totalCount);
  const hasPrevious = inventoryOffset > 0;
  const hasNext =
    invData !== null &&
    (Boolean(invData.next) || inventoryOffset + pageResults.length < totalCount);

  return (
    <div className="dashboard-page">
      <div className="operations-top">
        <div>
          <h1 className="page-title">Auditor Dashboard</h1>
          {summary.data && (
            <p className="last-updated">
              Generated at:{" "}
              {new Date(summary.data.generated_at).toLocaleString()}
            </p>
          )}
        </div>
      </div>

      {/* 1. Summary Section */}
      <section className="card" aria-labelledby="summary-heading">
        <h2 id="summary-heading" className="section-title">
          Warehouse Summary
        </h2>

        {summary.isLoading && !summary.data ? (
          <p className="muted-text" role="status">
            Loading summary metrics...
          </p>
        ) : summary.error && !summary.data ? (
          <div>
            <div className="alert-error" role="alert">
              {summary.error}
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void loadSummary(true)}
            >
              Retry
            </button>
          </div>
        ) : summary.data ? (
          <div className="summary-grid">
            <div className="summary-card">
              <span className="summary-label">Storage locations</span>
              <span className="summary-value">
                {summary.data.storage_locations}
              </span>
            </div>
            <div className="summary-card">
              <span className="summary-label">Occupied</span>
              <span className="summary-value">{summary.data.occupied}</span>
            </div>
            <div className="summary-card">
              <span className="summary-label">Free</span>
              <span className="summary-value">{summary.data.free}</span>
            </div>
            <div className="summary-card">
              <span className="summary-label">In-stock pallets</span>
              <span className="summary-value">
                {summary.data.in_stock_pallets}
              </span>
            </div>
            <div className="summary-card">
              <span className="summary-label">Total quantity</span>
              <span className="summary-value">
                {summary.data.total_quantity_in_stock.toLocaleString()}
              </span>
            </div>
          </div>
        ) : (
          <p className="muted-text">No summary data available.</p>
        )}
      </section>

      {/* 2. 7-Day Occupancy History */}
      <section className="card" aria-labelledby="occupancy-heading">
        <h2 id="occupancy-heading" className="section-title">
          7-Day Occupancy History
        </h2>

        {history.isLoading && !history.data ? (
          <p className="muted-text" role="status">
            Loading occupancy history...
          </p>
        ) : history.error && !history.data ? (
          <div>
            <div className="alert-error" role="alert">
              {history.error}
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void loadHistory(true)}
            >
              Retry
            </button>
          </div>
        ) : history.data && history.data.history.length > 0 ? (
          <OccupancyChart
            history={history.data.history}
            definition={history.data.definition}
          />
        ) : (
          <p className="muted-text">No occupancy history available.</p>
        )}
      </section>

      {/* 3. Current Inventory */}
      <section className="card" aria-labelledby="inventory-heading">
        <div className="section-header-row">
          <h2 id="inventory-heading" className="section-title">
            Current Inventory
          </h2>
          {invData && (
            <span className="muted-text">
              {totalCount === 0
                ? "Showing 0 of 0"
                : `Showing ${startItem}–${endItem} of ${totalCount}`}
            </span>
          )}
        </div>

        {inventory.isLoading && !invData ? (
          <p className="muted-text" role="status">
            Loading current inventory...
          </p>
        ) : inventory.error && !invData ? (
          <div>
            <div className="alert-error" role="alert">
              {inventory.error}
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void loadInventory(inventoryOffset, true)}
            >
              Retry
            </button>
          </div>
        ) : pageResults.length === 0 ? (
          <p className="muted-text">No pallets currently in stock.</p>
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Location</th>
                    <th scope="col">Pallet number</th>
                    <th scope="col">Barcode</th>
                    <th scope="col">Product name</th>
                    <th scope="col">Quantity</th>
                    <th scope="col">Loaded by</th>
                    <th scope="col">Loaded at</th>
                  </tr>
                </thead>
                <tbody>
                  {pageResults.map((item) => (
                    <tr key={item.id}>
                      <td>{item.location}</td>
                      <td>{item.pallet_number}</td>
                      <td>{item.barcode}</td>
                      <td>{item.product_name}</td>
                      <td>{item.quantity.toLocaleString()}</td>
                      <td>{item.loaded_by}</td>
                      <td>{new Date(item.loaded_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pagination-controls">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!hasPrevious || inventory.isLoading}
                onClick={() =>
                  setInventoryOffset((prev) =>
                    Math.max(0, prev - INVENTORY_PAGE_SIZE),
                  )
                }
              >
                Previous
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!hasNext || inventory.isLoading}
                onClick={() =>
                  setInventoryOffset((prev) => prev + INVENTORY_PAGE_SIZE)
                }
              >
                Next
              </button>
            </div>
          </>
        )}
      </section>

      {/* 4. Recent Activity */}
      <section className="card" aria-labelledby="activity-heading">
        <h2 id="activity-heading" className="section-title">
          Recent Activity
        </h2>

        {activity.isLoading && !activity.data ? (
          <p className="muted-text" role="status">
            Loading recent activity...
          </p>
        ) : activity.error && !activity.data ? (
          <div>
            <div className="alert-error" role="alert">
              {activity.error}
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void loadActivity(true)}
            >
              Retry
            </button>
          </div>
        ) : activity.data && activity.data.length === 0 ? (
          <p className="muted-text">No recent stock movements recorded.</p>
        ) : activity.data ? (
          <ul className="activity-list">
            {activity.data.map((movement) => (
              <li key={movement.id} className="activity-item">
                <div className="activity-main">
                  <span
                    className={`movement-badge movement-badge--${movement.type}`}
                  >
                    {movement.type}
                  </span>
                  <strong>{movement.pallet_number}</strong>
                  <span>at {movement.location}</span>
                  <span className="muted-text">by {movement.performed_by}</span>
                </div>
                <time
                  className="activity-time"
                  dateTime={movement.timestamp}
                >
                  {new Date(movement.timestamp).toLocaleString()}
                </time>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
