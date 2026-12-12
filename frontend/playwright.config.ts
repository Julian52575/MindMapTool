import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}/MindMapTool/`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1400, height: 900 } } },
    { name: "firefox", use: { ...devices["Desktop Firefox"], viewport: { width: 1400, height: 900 } } },
  ],
  // The production build, under the GitHub Pages path, as users get it. Its own
  // outDir: the dummy client below must never end up in the deployed dist/.
  webServer: {
    command: `npm run build -- --outDir dist-e2e && npx vite preview --outDir dist-e2e --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/MindMapTool/`,
    reuseExistingServer: !process.env.CI,
    // A dummy client turns the Google UI on; google.spec.ts stubs Google itself (D37).
    env: { VITE_GOOGLE_CLIENT_ID: "e2e-client.apps.googleusercontent.com", VITE_GOOGLE_API_KEY: "", VITE_GOOGLE_APP_ID: "" },
    timeout: 180_000,
  },
});
