const { defineConfig, devices } = require("@playwright/test");
module.exports = defineConfig({
  testDir: "./tests",
  timeout: 30000,
  retries: 0,
  workers: 2,
  use: { baseURL: "http://127.0.0.1:8197", trace: "retain-on-failure" },
  webServer: {
    command: "python3 scripts/serve-tests.py",
    url: "http://127.0.0.1:8197",
    reuseExistingServer: false,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "iphone", use: { ...devices["iPhone 13"] } },
    { name: "android", use: { ...devices["Pixel 5"] }, testMatch: /(platform|beta3|pro|ehr|builder|touchdowns|quality|discovery|market-board|propline|freshness|slip-drawer)\.spec\.js$/ },
  ],
});
