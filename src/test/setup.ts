import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { clearTokens } from "../api/tokenStore";

afterEach(() => {
  cleanup();
  clearTokens();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

