import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { setTokens } from "../api/tokenStore";
import { AuthProvider } from "../auth/AuthContext";
import type { LocationsResponse, ShuttleStatus, WarehouseLocation } from "../types/warehouse";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function build25Locations(): WarehouseLocation[] {
  const cols = ["A", "B", "C", "D", "E"];
  const list: WarehouseLocation[] = [];
  for (let row = 1; row <= 5; row++) {
    for (let colIdx = 0; colIdx < 5; colIdx++) {
      const code = `${cols[colIdx]}${row}`;
      if (code === "A1") {
        list.push({
          code,
          row,
          col: colIdx + 1,
          is_transfer_point: true,
          state: "transfer",
          pallet: null,
        });
      } else if (code === "B2") {
        list.push({
          code,
          row,
          col: colIdx + 1,
          is_transfer_point: false,
          state: "occupied",
          pallet: {
            id: 1,
            pallet_number: "P-123",
            barcode: "BC-123",
            product_name: "Widget Alpha",
            quantity: 40,
            loaded_at: "2026-11-27T10:00:00Z",
          },
        });
      } else {
        list.push({
          code,
          row,
          col: colIdx + 1,
          is_transfer_point: false,
          state: "free",
          pallet: null,
        });
      }
    }
  }
  return list;
}

const DEFAULT_LOCATIONS_RESPONSE: LocationsResponse = {
  server_time: "2026-11-27T12:00:00Z",
  locations: build25Locations(),
};

const DEFAULT_SHUTTLE: ShuttleStatus = {
  identifier: "SH-01",
  status: "idle",
  battery_percent: 88,
};

function renderOperations() {
  setTokens({ access: "valid-access", refresh: "valid-refresh" });
  return render(
    <MemoryRouter initialEntries={["/operations"]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("Operations screen", () => {
  it("renders 25 cells in API row-major order, shuttle card, and A1 is not actionable", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "tech1", role: "technician" });
      }
      if (url.endsWith("/api/locations/")) {
        return jsonResponse(DEFAULT_LOCATIONS_RESPONSE);
      }
      if (url.endsWith("/api/shuttle/")) {
        return jsonResponse(DEFAULT_SHUTTLE);
      }
      return jsonResponse({}, 404);
    });

    renderOperations();

    const grid = await screen.findByRole("group", {
      name: /warehouse locations/i,
    });
    const cells = within(grid).getAllByRole("button");
    expect(cells).toHaveLength(25);
    expect(cells[0]).toHaveAccessibleName("A1, transfer point");
    expect(cells[1]).toHaveAccessibleName("B1, free");
    expect(cells[4]).toHaveAccessibleName("E1, free");
    expect(cells[6]).toHaveAccessibleName("B2, occupied, pallet P-123");
    expect(cells[24]).toHaveAccessibleName("E5, free");

    // A1 is disabled and non-actionable
    expect(cells[0]).toBeDisabled();

    // Shuttle status card shows identifier, status, and battery text
    expect(screen.getByText("SH-01")).toBeInTheDocument();
    expect(screen.getByText("idle")).toBeInTheDocument();
    expect(screen.getByText("88%")).toBeInTheDocument();
  });

  it("shows load form when selecting a free cell and validates fields client-side", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "tech1", role: "technician" });
      }
      if (url.endsWith("/api/locations/")) {
        return jsonResponse(DEFAULT_LOCATIONS_RESPONSE);
      }
      if (url.endsWith("/api/shuttle/")) {
        return jsonResponse(DEFAULT_SHUTTLE);
      }
      return jsonResponse({}, 404);
    });

    const user = userEvent.setup();
    renderOperations();

    const b1Cell = await screen.findByRole("button", { name: "B1, free" });
    await user.click(b1Cell);

    expect(
      screen.getByRole("heading", { name: "Location B1" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/pallet number/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/barcode/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/product name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/quantity/i)).toBeInTheDocument();

    // Submit empty form -> validation errors appear
    await user.click(screen.getByRole("button", { name: /load pallet/i }));
    expect(screen.getByText("Pallet number is required.")).toBeInTheDocument();
    expect(screen.getByText("Barcode is required.")).toBeInTheDocument();
    expect(screen.getByText("Product name is required.")).toBeInTheDocument();
    expect(
      screen.getByText(/quantity must be a whole number between 1 and 1,000,000/i),
    ).toBeInTheDocument();

    // Exceed max length on pallet_number (51 chars)
    await user.type(screen.getByLabelText(/pallet number/i), "P".repeat(51));
    await user.type(screen.getByLabelText(/barcode/i), "BC-999");
    await user.type(screen.getByLabelText(/product name/i), "Widgets");
    await user.type(screen.getByLabelText(/quantity/i), "10");
    await user.click(screen.getByRole("button", { name: /load pallet/i }));

    expect(
      screen.getByText("Pallet number must be at most 50 characters."),
    ).toBeInTheDocument();
  });

  it("shows 409 location_occupied message and triggers a map refetch", async () => {
    let locationFetchCount = 0;
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me/")) {
          return jsonResponse({ username: "tech1", role: "technician" });
        }
        if (url.endsWith("/api/locations/")) {
          locationFetchCount += 1;
          return jsonResponse(DEFAULT_LOCATIONS_RESPONSE);
        }
        if (url.endsWith("/api/shuttle/")) {
          return jsonResponse(DEFAULT_SHUTTLE);
        }
        if (url.endsWith("/api/pallets/load/")) {
          return jsonResponse(
            {
              code: "location_occupied",
              message: "Location 'B1' is already occupied.",
              fields: { location_code: ["Location 'B1' is already occupied."] },
            },
            409,
          );
        }
        return jsonResponse({}, 404);
      });

    const user = userEvent.setup();
    renderOperations();

    await user.click(await screen.findByRole("button", { name: "B1, free" }));
    await user.type(screen.getByLabelText(/pallet number/i), "P-500");
    await user.type(screen.getByLabelText(/barcode/i), "BC-500");
    await user.type(screen.getByLabelText(/product name/i), "Bolts");
    await user.type(screen.getByLabelText(/quantity/i), "25");
    await user.click(screen.getByRole("button", { name: /load pallet/i }));

    expect(
      await screen.findByText("Location 'B1' is already occupied."),
    ).toBeInTheDocument();
    expect(locationFetchCount).toBe(2);
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/pallets\/load\/$/),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("asks for confirmation before unloading an occupied cell and works for admin", async () => {
    let unloadCalled = false;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "admin1", role: "admin" });
      }
      if (url.endsWith("/api/locations/")) {
        return jsonResponse(DEFAULT_LOCATIONS_RESPONSE);
      }
      if (url.endsWith("/api/shuttle/")) {
        return jsonResponse(DEFAULT_SHUTTLE);
      }
      if (url.endsWith("/api/locations/B2/unload/")) {
        unloadCalled = true;
        return jsonResponse({
          pallet: {
            id: 1,
            pallet_number: "P-123",
            barcode: "BC-123",
            product_name: "Widget Alpha",
            quantity: 40,
            status: "unloaded",
            loaded_at: "2026-11-27T10:00:00Z",
            unloaded_at: "2026-11-27T12:05:00Z",
          },
          location: { code: "B2", row: 2, col: 2, is_transfer_point: false },
        });
      }
      return jsonResponse({}, 404);
    });

    const user = userEvent.setup();
    renderOperations();

    await user.click(
      await screen.findByRole("button", { name: "B2, occupied, pallet P-123" }),
    );

    expect(screen.getByText("BC-123")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /unload pallet/i }));

    // Confirmation dialog appears; unload API has not been called yet
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(unloadCalled).toBe(false);

    await user.click(screen.getByRole("button", { name: /confirm unload/i }));
    expect(unloadCalled).toBe(true);
    expect(
      await screen.findByText(/unloaded pallet P-123 from B2/i),
    ).toBeInTheDocument();
  });

  it("shows error state with Retry button when initial fetch fails", async () => {
    let attempt = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "tech1", role: "technician" });
      }
      if (url.endsWith("/api/locations/")) {
        attempt += 1;
        if (attempt === 1) {
          return jsonResponse(
            { code: "server_error", message: "Backend unavailable", fields: {} },
            500,
          );
        }
        return jsonResponse(DEFAULT_LOCATIONS_RESPONSE);
      }
      if (url.endsWith("/api/shuttle/")) {
        return jsonResponse(DEFAULT_SHUTTLE);
      }
      return jsonResponse({}, 404);
    });

    const user = userEvent.setup();
    renderOperations();

    expect(await screen.findByText("Backend unavailable")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(
      await screen.findByRole("group", { name: /warehouse locations/i }),
    ).toBeInTheDocument();
  });
});
