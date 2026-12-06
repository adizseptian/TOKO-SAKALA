import fs from "fs";
import { chromium, defineConfig, devices } from "@playwright/test";

const FALLBACK_CHROMIUM_EXECUTABLE =
  "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell";
const defaultExecutable = chromium.executablePath();
const resolvedExecutablePath = fs.existsSync(defaultExecutable)
  ? undefined
  : fs.existsSync(FALLBACK_CHROMIUM_EXECUTABLE)
    ? FALLBACK_CHROMIUM_EXECUTABLE
    : undefined;

export default defineConfig({
  testDir: "./tests/playwright",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.TOKO_E2E_BASE_URL || "http://127.0.0.1:3000",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
    ...(resolvedExecutablePath
      ? {
          launchOptions: {
            executablePath: resolvedExecutablePath,
            args: ["--no-sandbox", "--disable-setuid-sandbox"],
          },
        }
      : {}),
  },
  webServer: process.env.TOKO_E2E_BASE_URL ? undefined : {
    command: "npm run dev",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
