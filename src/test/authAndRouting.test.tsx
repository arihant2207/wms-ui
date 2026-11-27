import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";
import { apiFetch, ApiError } from "../api/client";
import { setTokens } from "../api/tokenStore";
import { AuthProvider } from "../auth/AuthContext";
import type { Role } from "../types/auth";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderApp(initialPath = "/login") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

function mockLoginFlow(username: string, role: Role) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith("/api/auth/login/")) {
      return jsonResponse({ access: "access-123", refresh: "refresh-123" });
    }
    if (url.endsWith("/api/auth/me/")) {
      return jsonResponse({ username, role });
    }
    return jsonResponse({ code: "not_found", message: "Not found", fields: {} }, 404);
  });
}

describe("Auth and role-based routing", () => {
  it.each<[Role, string, RegExp]>([
    ["technician", "tech1", /warehouse operations/i],
    ["auditor", "aud1", /auditor dashboard/i],
    ["admin", "admin1", /warehouse operations/i],
  ])(
    "redirects %s to their default route after successful login",
    async (role, username, expectedHeading) => {
      mockLoginFlow(username, role);
      const user = userEvent.setup();
      renderApp("/login");

      await user.type(screen.getByLabelText(/username/i), username);
      await user.type(screen.getByLabelText(/password/i), "StrongPassword123!");
      await user.click(screen.getByRole("button", { name: /sign in/i }));

      expect(
        await screen.findByRole("heading", { name: expectedHeading }),
      ).toBeInTheDocument();
      expect(screen.getByText(username)).toBeInTheDocument();
      expect(screen.getByText(role)).toBeInTheDocument();
      expect(sessionStorage.getItem("wms_access_token")).toBe("access-123");
      expect(sessionStorage.getItem("wms_refresh_token")).toBe("refresh-123");
    },
  );

  it("shows the API error message when login fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse(
        {
          code: "authentication_failed",
          message: "No active account found with the given credentials",
          fields: {},
        },
        401,
      ),
    );

    const user = userEvent.setup();
    renderApp("/login");

    await user.type(screen.getByLabelText(/username/i), "baduser");
    await user.type(screen.getByLabelText(/password/i), "wrongpass");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText(
        "No active account found with the given credentials",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in/i })).toBeEnabled();
  });

  it("redirects unauthenticated users from guarded routes to /login", async () => {
    renderApp("/operations");

    expect(
      await screen.findByRole("heading", {
        name: /warehouse management system/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in/i })).toBeInTheDocument();
  });

  it("shows different nav links per role", async () => {
    // Technician: Operations only
    setTokens({ access: "t-access", refresh: "t-refresh" });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ username: "tech1", role: "technician" }));

    const { unmount } = renderApp("/operations");
    await screen.findByRole("heading", { name: /warehouse operations/i });
    expect(screen.getByRole("link", { name: "Operations" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
    unmount();

    // Auditor: Dashboard only
    setTokens({ access: "a-access", refresh: "a-refresh" });
    fetchSpy.mockResolvedValueOnce(jsonResponse({ username: "aud1", role: "auditor" }));

    const { unmount: unmountAuditor } = renderApp("/dashboard");
    await screen.findByRole("heading", { name: /auditor dashboard/i });
    expect(screen.queryByRole("link", { name: "Operations" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Users" })).not.toBeInTheDocument();
    unmountAuditor();

    // Admin: Operations, Dashboard, and Users
    setTokens({ access: "ad-access", refresh: "ad-refresh" });
    fetchSpy.mockResolvedValueOnce(jsonResponse({ username: "admin1", role: "admin" }));

    renderApp("/admin/users");
    await screen.findByRole("heading", { name: /user administration/i });
    expect(screen.getByRole("link", { name: "Operations" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Users" })).toBeInTheDocument();
  });

  it("shows Not allowed page when a role accesses an unauthorized route", async () => {
    setTokens({ access: "t-access", refresh: "t-refresh" });
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse({ username: "tech1", role: "technician" }),
    );

    renderApp("/dashboard");

    expect(
      await screen.findByRole("heading", { name: /not allowed/i }),
    ).toBeInTheDocument();
  });

  it("refreshes token once on 401 and retries the request", async () => {
    setTokens({ access: "expired-access", refresh: "valid-refresh" });

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse({ code: "token_not_valid", message: "Expired", fields: {} }, 401),
      )
      .mockResolvedValueOnce(jsonResponse({ access: "fresh-access" }, 200))
      .mockResolvedValueOnce(jsonResponse({ username: "aud1", role: "auditor" }, 200));

    const result = await apiFetch<{ username: string; role: string }>("/api/auth/me/");
    expect(result).toEqual({ username: "aud1", role: "auditor" });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(sessionStorage.getItem("wms_access_token")).toBe("fresh-access");
  });

  it("logs out when token refresh fails after 401", async () => {
    setTokens({ access: "expired-access", refresh: "expired-refresh" });

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse({ code: "token_not_valid", message: "Expired", fields: {} }, 401),
      )
      .mockResolvedValueOnce(
        jsonResponse({ code: "token_not_valid", message: "Invalid refresh", fields: {} }, 401),
      );

    await expect(apiFetch("/api/auth/me/")).rejects.toBeInstanceOf(ApiError);
    await waitFor(() => {
      expect(sessionStorage.getItem("wms_access_token")).toBeNull();
    });
  });
});

