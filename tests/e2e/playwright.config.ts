import { defineConfig, devices } from "@playwright/test";

/**
 * Scaffold only. Milestone 1 CI does not install Playwright browsers and does not run this project.
 * From the repo root, after `pnpm exec playwright install chromium`, run:
 *   pnpm exec playwright test --config tests/e2e/playwright.config.ts
 */
export default defineConfig({
  testDir: ".",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5173",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
