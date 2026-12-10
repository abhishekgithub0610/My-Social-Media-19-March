import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/messaging",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  outputDir: "test-results/messaging",
  use: {
    baseURL: process.env.MESSAGING_WEB_URL ?? "http://localhost:3000",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
});
