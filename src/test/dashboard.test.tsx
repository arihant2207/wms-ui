import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { setTokens } from "../api/tokenStore";
import { AuthProvider } from "../auth/AuthContext";
import type {
  ActivityResponse,
  DashboardSummary,
  OccupancyHistoryResponse,
  PaginatedInventoryResponse,
} from "../types/dashboard";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const MOCK_SUMMARY: DashboardSummary = {
  storage_locations: 24,
  occupied: 6,
  free: 18,
  in_stock_pallets: 6,
  total_quantity_in_stock: 450,
  generated_at: "2026-11-27T12:00:00Z",
};

const MOCK_HISTORY: OccupancyHistoryResponse = {
  definition:
    "Calendar days run 00:00 to 24:00 in Asia/Kolkata. Today reports the live in_stock count.",
  history: [
    { date: "2026-11-21", occupied: 2, free: 22, basis: "end_of_day" },
    { date: "2026-11-22", occupied: 3, free: 21, basis: "end_of_day" },
    { date: "2026-11-23", occupied: 4, free: 20, basis: "end_of_day" },
    { date: "2026-11-24", occupied: 4, free: 20, basis: "end_of_day" },
    { date: "2026-11-25", occupied: 5, free: 19, basis: "end_of_day" },
    { date: "2026-11-26", occupied: 5, free: 19, basis: "end_of_day" },
    { date: "2026-11-27", occupied: 6, free: 18, basis: "live" },
  ],
};

const MOCK_INVENTORY: PaginatedInventoryResponse = {
  count: 2,
  next: null,
  previous: null,
  results: [
    {
      id: 1,
      pallet_number: "P-101",
      barcode: "BC-101",
      product_name: "Steel Bolts",
      quantity: 200,
      location: "B1",
      loaded_at: "2026-11-27T09:00:00Z",
      loaded_by: "tech1",
    },
    {
      id: 2,
      pallet_number: "P-102",
      barcode: "BC-102",
      product_name: "Copper Wire",
      quantity: 250,
      location: "C2",
      loaded_at: "2026-11-27T10:00:00Z",
      loaded_by: "tech1",
    },
  ],
};

const MOCK_ACTIVITY: ActivityResponse = {
  results: [
    {
      id: 10,
      type: "load",
      pallet_number: "P-102",
      location: "C2",
      performed_by: "tech1",
      timestamp: "2026-11-27T10:00:00Z",
    },
  ],
};

function renderDashboard() {
  setTokens({ access: "aud-access", refresh: "aud-refresh" });
  return render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("Auditor Dashboard", () => {
  it("renders summary cards, 7-day chart data table with definition, inventory, and activity", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "aud1", role: "auditor" });
      }
      if (url.endsWith("/api/dashboard/summary/")) {
        return jsonResponse(MOCK_SUMMARY);
      }
      if (url.includes("/api/dashboard/occupancy-history/")) {
        return jsonResponse(MOCK_HISTORY);
      }
      if (url.includes("/api/dashboard/inventory/")) {
        return jsonResponse(MOCK_INVENTORY);
      }
      if (url.includes("/api/dashboard/activity/")) {
        return jsonResponse(MOCK_ACTIVITY);
      }
      return jsonResponse({}, 404);
    });

    renderDashboard();

    // Summary
    expect(
      await screen.findByRole("heading", { name: /auditor dashboard/i }),
    ).toBeInTheDocument();
    const summarySection = screen
      .getByRole("heading", { name: /warehouse summary/i })
      .closest("section")!;
    expect(await within(summarySection).findByText("450")).toBeInTheDocument();
    expect(within(summarySection).getByText("24")).toBeInTheDocument();

    // Chart data table lists 7 days + header (8 rows) and definition text
    const occupancySection = screen
      .getByRole("heading", { name: /7-day occupancy history/i })
      .closest("section")!;
    const chartTable = await within(occupancySection).findByRole("table");
    const rows = within(chartTable).getAllByRole("row");
    expect(rows).toHaveLength(8);
    expect(within(chartTable).getByText("2026-11-21")).toBeInTheDocument();
    expect(within(chartTable).getByText("2026-11-27")).toBeInTheDocument();
    expect(within(chartTable).getByText("live")).toBeInTheDocument();
    expect(
      within(occupancySection).getByText(MOCK_HISTORY.definition),
    ).toBeInTheDocument();

    // Inventory
    expect(await screen.findByText("Showing 1–2 of 2")).toBeInTheDocument();
    expect(screen.getByText("P-101")).toBeInTheDocument();
    expect(screen.getByText("Steel Bolts")).toBeInTheDocument();

    // Activity
    const activitySection = screen
      .getByRole("heading", { name: /recent activity/i })
      .closest("section")!;
    expect(await within(activitySection).findByText("P-102")).toBeInTheDocument();
    expect(within(activitySection).getByText("load")).toBeInTheDocument();
  });

  it("shows Retry on a failing section without breaking the other sections", async () => {
    let summaryCalls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "aud1", role: "auditor" });
      }
      if (url.endsWith("/api/dashboard/summary/")) {
        summaryCalls += 1;
        if (summaryCalls === 1) {
          return jsonResponse(
            { code: "server_error", message: "Summary service down", fields: {} },
            500,
          );
        }
        return jsonResponse(MOCK_SUMMARY);
      }
      if (url.includes("/api/dashboard/occupancy-history/")) {
        return jsonResponse(MOCK_HISTORY);
      }
      if (url.includes("/api/dashboard/inventory/")) {
        return jsonResponse(MOCK_INVENTORY);
      }
      if (url.includes("/api/dashboard/activity/")) {
        return jsonResponse(MOCK_ACTIVITY);
      }
      return jsonResponse({}, 404);
    });

    const user = userEvent.setup();
    renderDashboard();

    // Summary section shows error + Retry, while Inventory still renders
    expect(
      await screen.findByText("Summary service down"),
    ).toBeInTheDocument();
    expect(screen.getByText("P-101")).toBeInTheDocument();

    const summarySection = screen
      .getByRole("heading", { name: /warehouse summary/i })
      .closest("section")!;
    await user.click(
      within(summarySection).getByRole("button", { name: /retry/i }),
    );

    expect(await screen.findByText("450")).toBeInTheDocument();
  });

  it("blocks technician from opening /dashboard", async () => {
    setTokens({ access: "tech-access", refresh: "tech-refresh" });
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "tech1", role: "technician" });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: /not allowed/i }),
    ).toBeInTheDocument();
  });
});
