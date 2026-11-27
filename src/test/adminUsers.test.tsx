import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { setTokens } from "../api/tokenStore";
import { AuthProvider } from "../auth/AuthContext";
import type { ManagedUser } from "../types/users";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const MOCK_USERS: ManagedUser[] = [
  {
    id: 1,
    username: "admin1",
    role: "admin",
    is_active: true,
    date_joined: "2026-11-20T08:00:00Z",
  },
  {
    id: 2,
    username: "tech1",
    role: "technician",
    is_active: true,
    date_joined: "2026-11-21T08:00:00Z",
  },
  {
    id: 3,
    username: "aud1",
    role: "auditor",
    is_active: false,
    date_joined: "2026-11-22T08:00:00Z",
  },
];

function renderAdminUsers() {
  setTokens({ access: "admin-access", refresh: "admin-refresh" });
  return render(
    <MemoryRouter initialEntries={["/admin/users"]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("Admin Users screen", () => {
  it("renders users list and hides role-change control for admin accounts", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "admin1", role: "admin" });
      }
      if (url.endsWith("/api/users/")) {
        return jsonResponse(MOCK_USERS);
      }
      return jsonResponse({}, 404);
    });

    renderAdminUsers();

    const table = await screen.findByRole("table");
    expect(within(table).getByText("admin1")).toBeInTheDocument();
    expect(within(table).getByText("tech1")).toBeInTheDocument();
    expect(within(table).getByText("aud1")).toBeInTheDocument();
    expect(within(table).getByText("Inactive")).toBeInTheDocument();

    // Admin account has no role-change select; non-admin accounts do
    expect(
      screen.queryByRole("combobox", { name: "Role for admin1" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Role for tech1" }),
    ).toBeInTheDocument();
  });

  it("shows API field error when create-user fails", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "admin1", role: "admin" });
      }
      if (url.endsWith("/api/users/") && (!init?.method || init.method === "GET")) {
        return jsonResponse(MOCK_USERS);
      }
      if (url.endsWith("/api/users/") && init?.method === "POST") {
        return jsonResponse(
          {
            code: "invalid",
            message: "Validation failed.",
            fields: { username: ["A user with this username already exists."] },
          },
          400,
        );
      }
      return jsonResponse({}, 404);
    });

    const user = userEvent.setup();
    renderAdminUsers();

    await screen.findByRole("table");

    await user.type(screen.getByLabelText(/^username$/i), "tech1");
    await user.type(
      screen.getByLabelText(/^password$/i),
      "ValidLongPass123!",
    );
    await user.click(screen.getByRole("button", { name: /create user/i }));

    expect(
      await screen.findByText("A user with this username already exists."),
    ).toBeInTheDocument();
  });

  it("displays API safeguard error message when deactivating own account", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "admin1", role: "admin" });
      }
      if (url.endsWith("/api/users/") && (!init?.method || init.method === "GET")) {
        return jsonResponse(MOCK_USERS);
      }
      if (url.endsWith("/api/users/1/") && init?.method === "PATCH") {
        return jsonResponse(
          {
            code: "cannot_deactivate_self",
            message: "You cannot deactivate your own account.",
            fields: { is_active: ["You cannot deactivate your own account."] },
          },
          400,
        );
      }
      return jsonResponse({}, 404);
    });

    const user = userEvent.setup();
    renderAdminUsers();

    const table = await screen.findByRole("table");
    const adminRow = within(table).getByText("admin1").closest("tr")!;
    await user.click(within(adminRow).getByRole("button", { name: /deactivate/i }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /confirm deactivate/i }),
    );

    expect(
      await screen.findByText("You cannot deactivate your own account."),
    ).toBeInTheDocument();
  });

  it("blocks auditor from opening /admin/users", async () => {
    setTokens({ access: "aud-access", refresh: "aud-refresh" });
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/me/")) {
        return jsonResponse({ username: "aud1", role: "auditor" });
      }
      return jsonResponse({}, 404);
    });

    render(
      <MemoryRouter initialEntries={["/admin/users"]}>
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

