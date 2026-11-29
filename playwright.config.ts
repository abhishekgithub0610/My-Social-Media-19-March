import { defineConfig, devices } from "@playwright/test";

const debug = process.env.PWDEBUG === "1";
const slowMo = Number(process.env.SLAMBOOK_SLOW_MO_MS ?? "450");
const slow = process.env.npm_lifecycle_event === "test:slambook:slow";
if (!Number.isFinite(slowMo) || slowMo < 0 || slowMo > 10000) {
  throw new Error("SLAMBOOK_SLOW_MO_MS must be between 0 and 10000.");
}

export default defineConfig({
  testDir: "./tests/slambook",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: debug ? 0 : 120_000,
  expect: { timeout: debug ? 300_000 : 10_000 },
  outputDir: "test-results/slambook",
  reporter: [["list"], ["html", { outputFolder: "playwright-report/slambook", open: "never" }]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:3000",
    headless: !(debug || slow),
    launchOptions: { slowMo: slow ? slowMo : 0 },
    actionTimeout: debug ? 0 : 15_000,
    navigationTimeout: debug ? 0 : 30_000,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [
    { name: "public-browser", testMatch: "public.spec.ts", use: {
      trace: { mode: "retain-on-failure", snapshots: false, screenshots: true, sources: false },
      screenshot: "only-on-failure",
    } },
    { name: "frontend", testMatch: "frontend.spec.ts" },
    { name: "api", testMatch: "api.spec.ts" },
    { name: "privacy", testMatch: "privacy.spec.ts" },
    { name: "concurrency", testMatch: "concurrency.spec.ts" },
  ],
});
