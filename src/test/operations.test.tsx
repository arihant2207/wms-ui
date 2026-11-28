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

  it("opens accessible Load dialog with preselected free cell and validates fields client-side", async () => {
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

    await user.click(
      screen.getByRole("button", { name: /load pallet into b1/i }),
    );

    const dialog = screen.getByRole("dialog", { name: /load pallet/i });
    expect(dialog).toHaveAttribute("aria-modal", "true");

    const locationSelect = within(dialog).getByLabelText(/destination location/i) as HTMLSelectElement;
    expect(locationSelect.value).toBe("B1");
    const optionValues = Array.from(locationSelect.options).map((opt) => opt.value);
    expect(optionValues).not.toContain("A1");
    expect(optionValues).not.toContain("B2");

    expect(within(dialog).getByLabelText(/pallet number/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/barcode/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/product name/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/quantity/i)).toBeInTheDocument();

    // Submit empty fields (clear destination first) -> validation errors appear
    await user.selectOptions(locationSelect, "");
    await user.click(within(dialog).getByRole("button", { name: /^load pallet$/i }));
    expect(within(dialog).getByText("Destination location is required.")).toBeInTheDocument();
    expect(within(dialog).getByText("Pallet number is required.")).toBeInTheDocument();
    expect(within(dialog).getByText("Barcode is required.")).toBeInTheDocument();
    expect(within(dialog).getByText("Product name is required.")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/quantity must be a whole number between 1 and 1,000,000/i),
    ).toBeInTheDocument();

    // Exceed max length on pallet_number (51 chars)
    await user.selectOptions(locationSelect, "B1");
    await user.type(within(dialog).getByLabelText(/pallet number/i), "P".repeat(51));
    await user.type(within(dialog).getByLabelText(/barcode/i), "BC-999");
    await user.type(within(dialog).getByLabelText(/product name/i), "Widgets");
    await user.type(within(dialog).getByLabelText(/quantity/i), "10");
    await user.click(within(dialog).getByRole("button", { name: /^load pallet$/i }));

    expect(
      within(dialog).getByText("Pallet number must be at most 50 characters."),
    ).toBeInTheDocument();

    // Escape closes dialog
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /load pallet/i })).not.toBeInTheDocument();
  });

  it("shows 409 location_occupied message in Load dialog and triggers a map refetch", async () => {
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
    await user.click(
      screen.getByRole("button", { name: /load pallet into b1/i }),
    );
    const dialog = screen.getByRole("dialog", { name: /load pallet/i });
    await user.type(within(dialog).getByLabelText(/pallet number/i), "P-500");
    await user.type(within(dialog).getByLabelText(/barcode/i), "BC-500");
    await user.type(within(dialog).getByLabelText(/product name/i), "Bolts");
    await user.type(within(dialog).getByLabelText(/quantity/i), "25");
    await user.click(within(dialog).getByRole("button", { name: /^load pallet$/i }));

    const alerts = await within(dialog).findAllByText(
      "Location 'B1' is already occupied.",
    );
    expect(alerts.length).toBeGreaterThanOrEqual(1);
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

  it("allows auditor to view map and pallet details in strictly read-only mode", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "aud1", role: "auditor" });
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

    await screen.findByRole("group", { name: /warehouse locations/i });
    expect(
      screen.queryByRole("button", { name: /load pallet/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "B1, free" }));
    expect(
      screen.getByText(/storage location B1 is currently free/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /load pallet/i }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "B2, occupied, pallet P-123" }),
    );
    expect(screen.getByText("BC-123")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /unload pallet/i }),
    ).not.toBeInTheDocument();
  });

  it("polls every 3s, refreshes on visibilitychange, avoids overlapping requests, keeps selected details current, and preserves Load dialog input", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let locationCalls = 0;
      let currentResponse: LocationsResponse = DEFAULT_LOCATIONS_RESPONSE;
      let holdSecondPoll = false;
      let resolveHeldPoll: ((res: Response) => void) | null = null;

      vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
        const url = String(input);
        if (url.endsWith("/api/auth/me/")) {
          return Promise.resolve(
            jsonResponse({ username: "tech1", role: "technician" }),
          );
        }
        if (url.endsWith("/api/locations/")) {
          locationCalls += 1;
          if (holdSecondPoll && locationCalls === 2) {
            return new Promise<Response>((resolve) => {
              resolveHeldPoll = resolve;
            });
          }
          return Promise.resolve(jsonResponse(currentResponse));
        }
        if (url.endsWith("/api/shuttle/")) {
          return Promise.resolve(jsonResponse(DEFAULT_SHUTTLE));
        }
        return Promise.resolve(jsonResponse({}, 404));
      });

      const user = userEvent.setup({
        advanceTimers: (ms) => vi.advanceTimersByTime(ms),
      });
      renderOperations();

      await screen.findByRole("group", { name: /warehouse locations/i });
      expect(locationCalls).toBe(1);

      // Select B2 to observe live updates on selected pallet details
      await user.click(
        screen.getByRole("button", { name: "B2, occupied, pallet P-123" }),
      );
      const detailPanel = screen.getByRole("complementary");
      expect(within(detailPanel).getByText("Widget Alpha")).toBeInTheDocument();

      // Open Load dialog and type values; background poll must not reset them
      await user.click(screen.getByRole("button", { name: /^load pallet$/i }));
      const dialog = screen.getByRole("dialog", { name: /load pallet/i });
      const palletInput = within(dialog).getByLabelText(/pallet number/i) as HTMLInputElement;
      await user.type(palletInput, "P-DRAFT");

      // Hold the 2nd poll in-flight and verify a 3rd interval tick does not overlap
      holdSecondPoll = true;
      await vi.advanceTimersByTimeAsync(3_000);
      expect(locationCalls).toBe(2);
      await vi.advanceTimersByTimeAsync(3_000);
      expect(locationCalls).toBe(2);

      // Update B2 pallet product name and resolve held poll
      currentResponse = {
        ...DEFAULT_LOCATIONS_RESPONSE,
        server_time: "2026-11-27T12:00:03Z",
        locations: DEFAULT_LOCATIONS_RESPONSE.locations.map((loc) =>
          loc.code === "B2" && loc.pallet
            ? {
                ...loc,
                pallet: { ...loc.pallet, product_name: "Widget Beta" },
              }
            : loc,
        ),
      };
      holdSecondPoll = false;
      resolveHeldPoll!(jsonResponse(currentResponse));

      expect(
        await within(detailPanel).findByText("Widget Beta"),
      ).toBeInTheDocument();
      expect(palletInput.value).toBe("P-DRAFT");

      // Visibility change to visible triggers immediate refresh
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
      expect(locationCalls).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
