import { defineConfig } from "@playwright/test";

const local = "http://127.0.0.1:5182";
const demo = process.env.RIABIL_BASE_URL;
export default defineConfig({
  outputDir: process.env.RIABIL_RESTART ? "test-results/restart" : "test-results/browser",
  reporter: [["list"], ["./tests/summary.ts"]],
  testDir: "./tests",
  workers: 1,
  timeout: 45_000,
  use: {
    channel: process.env.RIABIL_BROWSER,
    viewport: { width: 1280, height: 850 },
    locale: "it-IT",
    timezoneId: "Europe/Rome",
    screenshot: "off",
  },
  webServer: {
    command: "npm run dev -- --port 5182 --strictPort",
    url: local,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "components", testMatch: /\.ui\.spec\.ts$/, use: { baseURL: local } },
    { name: "demo", testMatch: /\.e2e\.spec\.ts$/, use: { baseURL: demo || local } },
  ],
});
