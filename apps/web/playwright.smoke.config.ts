import { defineConfig, devices } from "@playwright/test";

/**
 * Quick checks of a site that is already running: the test site, the version about to go live, then the live site
 * (docs/RELEASES.md). They only read, because the last two use the live database. The full suite is playwright.config.ts.
 *
 *   SMOKE_URL=https://works.wonderapps.biz npx playwright test -c playwright.smoke.config.ts
 */
if (!process.env.SMOKE_URL) throw new Error("SMOKE_URL is not set.");
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: "smoke",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 1,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  globalTimeout: 5 * 60_000,
  outputDir: "test-results/smoke",
  // No traces: they would keep the request headers, and this repository's run files are public.
  reporter: [["list"], ["json", { outputFile: process.env.SMOKE_REPORT || "test-results/smoke.json" }]],
  // SMOKE_CHANNEL: GitHub's machines come with Chrome, so the live check downloads no browser there.
  use: { baseURL: process.env.SMOKE_URL, trace: "off", launchOptions: { executablePath }, ...(process.env.SMOKE_CHANNEL && { channel: process.env.SMOKE_CHANNEL }) },
  projects: [
    // Each page is opened once, on a phone: that is how most people open them.
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testMatch: /services\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /pages\.spec\.ts/ },
  ],
});
