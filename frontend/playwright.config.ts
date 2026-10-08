import { defineConfig } from "@playwright/test";

// Browser check against the running Docker stack (frontend :3000, Keycloak :8080).
// Base URL: E2E_BASE_URL (default http://localhost:3000). Run with `npm run e2e`.
export default defineConfig({
  testDir: "e2e",
  workers: 1, // one conversation at a time: the Groq free tier is the limit, not the CPU
  retries: 0, // a retry would ask the LLM again
  timeout: 180_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    browserName: "chromium",
    trace: "retain-on-failure",
  },
});
