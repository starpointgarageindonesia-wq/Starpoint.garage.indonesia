import {defineConfig} from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 65000,
  expect: {timeout: 15000},
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", {open: "never", outputFolder: "playwright-report"}]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ignoreHTTPSErrors: false,
  },
  projects: [
    {name: "mobile-chromium", use: {
      browserName: "chromium", viewport: {width: 390,height:844},
      isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    }},
    {name: "tablet-chromium", use: {
      browserName: "chromium", viewport: {width: 820,height:1180},
      isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    }},
  ],
  webServer: {
    command: "python3 -m http.server 4173 --directory public --bind 127.0.0.1",
    url: "http://127.0.0.1:4173/member.html",
    reuseExistingServer: !process.env.CI,
    timeout: 20000,
  },
});
