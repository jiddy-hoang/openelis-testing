import { defineConfig } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const root = __dirname;
const settingsFile = path.join(root, ".local/runtime.json");
const settings = fs.existsSync(settingsFile)
  ? JSON.parse(fs.readFileSync(settingsFile, "utf8"))
  : {};
if (settings.browserPath)
  process.env.PLAYWRIGHT_BROWSERS_PATH = settings.browserPath;
if (settings.temporaryPath)
  process.env.TEMP = process.env.TMP = settings.temporaryPath;
process.env.PLAYWRIGHT_SKIP_BROWSER_GC = "1";
const artifacts =
  process.env.ST_ARTIFACT_DIR || path.join(root, ".runs/development");

export default defineConfig({
  testDir: "./tests",
  testMatch: ["S*.spec.ts"],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  outputDir: path.join(artifacts, "test-results"),
  reporter: [
    ["list"],
    ["html", { outputFolder: path.join(artifacts, "html"), open: "never" }],
    ["json", { outputFile: path.join(artifacts, "results.json") }],
    ["junit", { outputFile: path.join(artifacts, "junit.xml") }],
  ],
  use: {
    baseURL: "https://localhost:18443",
    // Only this disposable localhost test stack uses the generated self-signed CA.
    // bootstrap.py separately verifies the CA and hostname before preparing accounts.
    ignoreHTTPSErrors: true,
    locale: "en",
    viewport: { width: 1440, height: 1000 },
    serviceWorkers: "block",
    navigationTimeout: 30_000,
    actionTimeout: 20_000,
    screenshot: "only-on-failure",
    trace: "off",
    video: "off",
  },
  projects: [{ name: "team-system", testMatch: ["S*.spec.ts"] }],
});
