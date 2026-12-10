// Development-only DOM evidence; this script does not produce a test verdict.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const settings = JSON.parse(
  fs.readFileSync(path.join(root, ".local/runtime.json"), "utf8"),
);
process.env.PLAYWRIGHT_BROWSERS_PATH = settings.browserPath;
process.env.TEMP = process.env.TMP = settings.temporaryPath;
const { chromium } = require("playwright");
const data = JSON.parse(
  fs.readFileSync(path.join(root, ".local/accounts.json"), "utf8"),
);
const profile = data.profiles[process.argv[2] || "reception"];
const target = process.argv[3] || "/order/clinical/enter";
if (!profile || !target.startsWith("/") || target.startsWith("//"))
  throw Error("Unknown local profile or route");
(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    locale: "en",
    serviceWorkers: "block",
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  try {
    await page.goto(data.baseURL + "/login");
    await page.locator("#loginName").fill(profile.username);
    await page.locator("#password").fill(profile.password);
    await page.locator('[data-cy="loginButton"]').click();
    await page.waitForURL(data.baseURL + "/", { timeout: 60000 });
    await page.goto(data.baseURL + target, {
      waitUntil: "networkidle",
      timeout: 60000,
    });
    const evidence = await page.locator("body").innerText();
    console.log(
      JSON.stringify(
        {
          url: page.url(),
          text: evidence.slice(0, 18000),
          inputs: await page
            .locator("input,select,textarea")
            .evaluateAll((es) =>
              es.map((e) => ({
                tag: e.tagName,
                id: e.id,
                name: e.name,
                type: e.type,
                value: e.type === "password" ? "[redacted]" : e.value,
                placeholder: e.placeholder,
              })),
            ),
        },
        null,
        2,
      ),
    );
    const out = path.join(settings.artifactRoot, "inspection");
    fs.mkdirSync(out, { recursive: true });
    await page.screenshot({
      path: path.join(out, profile.username + ".png"),
      fullPage: true,
    });
  } finally {
    await context.close();
    await browser.close();
  }
})();
