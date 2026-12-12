/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { execSync } from "node:child_process";
import { defineConfig, loadEnv } from "vite";

// CI and local builds have .git; the Docker image does not, so VITE_COMMIT can set it.
function commitHash(): string {
  if (process.env.VITE_COMMIT) return process.env.VITE_COMMIT;
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "unknown";
  }
}

// https://vite.dev/config/
export default defineConfig(({ command, mode, isPreview }) => ({
  // GitHub Pages serves the app under /MindMapTool/; VITE_BASE overrides it (the Docker image uses /).
  base: command === "build" || isPreview ? (loadEnv(mode, ".", "VITE_").VITE_BASE || "/MindMapTool/") : "/",
  plugins: [react()],
  define: { __COMMIT_HASH__: JSON.stringify(commitHash()) },
  server: {
    // 0.0.0.0 so the dev container's published port reaches it.
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
  },
  build: {
    chunkSizeWarningLimit: 1500,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.ts",
    include: ["src/**/*.test.{ts,tsx}"],
    // axe scans under coverage take ~2.5 s locally; the 5 s default times out on a loaded machine or CI runner.
    testTimeout: 15_000,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      thresholds: {
        "src/{model,io,render,storage}/**": { lines: 90 },
      },
    },
  },
}));
