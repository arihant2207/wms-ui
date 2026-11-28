import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const nodeEnv =
  (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env ?? {};

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, ".", "");
  const host = (nodeEnv.HOST ?? fileEnv.HOST)?.trim();
  const rawPort = nodeEnv.PORT ?? fileEnv.PORT;
  const port = rawPort ? Number(rawPort) : undefined;

  return {
    plugins: [react()],
    envPrefix: ["VITE_", "API_BASE_URL", "REACT_APP_API_BASE_URL"],
    server: {
      ...(host ? { host } : {}),
      ...(port && Number.isFinite(port) ? { port } : {}),
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: "./src/test/setup.ts",
      css: false,
      exclude: ["e2e/**", "node_modules/**", "dist/**"],
    },
  };
});
