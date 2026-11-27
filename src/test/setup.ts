import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { registerLogoutHandler } from "../api/client";
import { clearTokens } from "../api/tokenStore";

afterEach(() => {
  cleanup();
  registerLogoutHandler(null);
  clearTokens();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
