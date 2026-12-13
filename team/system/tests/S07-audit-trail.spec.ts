import {
  test,
  expect,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { query } from "../support/tung-fixtures";
import { account, accounts } from "../support/accounts";
import { API, evidence, rolePage } from "../support/ui";
import {
  createOrderThroughUI,
  generatedNumber,
  recordFixture,
} from "../support/orders";

const AUDIT_API = API + "/rest/AuditTrailReport";

const searchInput = (page: Page) =>
  page.getByRole("textbox", { name: "Lab No" });
const searchButton = (page: Page) =>
  page.getByRole("button", { name: "View Report", exact: true });
const resultArea = (page: Page) => page.locator("body");

type Row = Record<string, unknown>;
async function createOwnedOrder(browser: Browser, info: TestInfo) {
  const reception = await rolePage(browser, "reception");
  try {
    const order = await createOrderThroughUI(reception.page, info);
    // The report uses SystemUser.getDisplayName(), not the login name.
    // Verify the insertion separately even if the report itself denies access.
    expect(order.labNumber).toMatch(/^[A-Za-z0-9-]+$/);
    const userId = account("reception").systemUserId;
    expect(String(userId)).toMatch(/^\d+$/);
    const event =
      query(`SELECT u.last_name||','||u.first_name,h.activity,h.timestamp
      FROM sample s JOIN history h ON h.reference_id::text=s.id::text
      JOIN reference_tables r ON h.reference_table=r.id
      JOIN system_user u ON u.id=h.sys_user_id
      WHERE s.accession_number='${order.labNumber}' AND r.name='SAMPLE'
      AND h.activity='I' AND u.id=${userId};`);
    const [actor, activity, time] = event.split("|");
    expect(actor).toBe("Test Reception,System");
    expect(activity).toBe("I");
    expect(time).toBeTruthy();
    console.log(
      "S07_FIXTURE",
      JSON.stringify({ lab: order.labNumber, actor, activity, time }),
    );
    return { ...order, actor };
  } finally {
    await reception.context.close();
  }
}

const ms = (v: unknown) =>
  typeof v === "number" ? v : Date.parse(String(v).replace(" ", "T"));

async function searchAudit(page: Page, labNumber: string) {
  await searchInput(page).fill(labNumber);
  const [response] = await Promise.all([
    page.waitForResponse((r) => {
      const u = new URL(r.url());
      return (
        u.pathname === AUDIT_API &&
        u.searchParams.get("accessionNumber") === labNumber &&
        r.request().method() === "GET"
      );
    }),
    searchButton(page).click(),
  ]);
  expect(response.status(), "Audit Trail query").toBe(200);
  const report = await response.json();
  if (report.log?.length) expect(report.accessionNumber).toBe(labNumber);
  return report.log as Row[] | null;
}

async function verifyHistory(page: Page, labNumber: string, actor: string) {
  const log = await searchAudit(page, labNumber);
  if (!Array.isArray(log) || !log.length)
    throw new Error("Expected an audit event for the order");
  const times = log.map((r) => ms(r.timeStamp));
  expect(times.every(Number.isFinite)).toBe(true);
  expect(
    times.every((t, i) => !i || times[i - 1] <= t) ||
      times.every((t, i) => !i || times[i - 1] >= t),
    "Chronological event order",
  ).toBe(true);
  const rows = page.getByRole("table").locator("tbody tr");
  await expect(rows).toHaveCount(log.length);
  const labels = await page.evaluate(
    (stamps) =>
      stamps.map((t) =>
        new Date(t).toLocaleString(navigator.language, {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }),
      ),
    times,
  );
  for (const [i, entry] of log.entries()) {
    const cells = rows.nth(i).getByRole("cell");
    await expect(cells.nth(0)).toHaveText(labels[i]);
    for (const [j, key] of [
      "item",
      "attribute",
      "identifier",
      "user",
      "oldValue",
      "newValue",
    ].entries()) {
      if (entry[key] != null)
        await expect(cells.nth(j + 1)).toHaveText(String(entry[key]));
    }
  }
  await expect(page.getByRole("table")).toContainText(actor);
  expect(
    log.some(
      (r) => String(r.user ?? "").includes(actor) && (r.attribute || r.item),
    ),
    "Event by the fixture creator",
  ).toBe(true);
}

async function openQms(page: Page) {
  const nav = page.getByRole("navigation", { name: "Side navigation" });
  for (const name of ["Quality Assurance", "QMS & Improvement"])
    await nav.getByRole("button", { name, exact: true }).click();
  await expect(nav.locator('a[href$="/qms/capa-register"]')).toBeVisible();
  return nav;
}

async function openReport(page: Page, info: TestInfo) {
  const nav = await openQms(page);
  await nav.getByRole("button", { name: "Audit Trail", exact: true }).click();
  await nav.getByText("Order Events", { exact: true }).click();
  const input = searchInput(page);
  await expect(
    input.or(page.getByText("Access Denied", { exact: true })).first(),
  ).toBeVisible();
  await evidence(page, info, "order-events");
  await expect(
    input,
    "Order Events should allow this role to search",
  ).toBeVisible({ timeout: 3000 });
}

async function asAdmin(
  browser: Browser,
  info: TestInfo,
  run: (page: Page) => Promise<void>,
) {
  const { ST_ADMIN_USER: user, ST_ADMIN_PASSWORD: password } = process.env;
  if (!user || !password)
    throw Error(
      "Set ST_ADMIN_USER and ST_ADMIN_PASSWORD for the local test administrator",
    );
  const context = await browser.newContext({
    baseURL: accounts().baseURL,
    ignoreHTTPSErrors: true,
    locale: "en",
    serviceWorkers: "block",
  });
  try {
    const page = await context.newPage();
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.fill("#loginName", user);
    await page.fill("#password", password);
    await page.click('[data-cy="loginButton"]');
    await expect(page).toHaveURL(accounts().baseURL + "/");
    const session = await (await page.request.get(API + "/session")).json();
    expect(session.loginName).toBe(user);
    expect(session.roles).toContain("Global Administrator");
    await openReport(page, info);
    await run(page);
  } finally {
    await context.close();
  }
}

test.describe("US07 Audit Trail @tung", () => {
  test("TC_S07_01 admin reads only the selected order history", async ({
    browser,
  }, info) => {
    const a = await createOwnedOrder(browser, info),
      b = await createOwnedOrder(browser, info);
    await recordFixture(info, {
      sampleA: a.labNumber,
      controlSampleB: b.labNumber,
    });
    await asAdmin(browser, info, async (page) => {
      await verifyHistory(page, a.labNumber, a.actor);
      await expect(resultArea(page)).not.toContainText(b.labNumber);
      await expect(resultArea(page)).not.toContainText(b.patient.nationalId);
      await evidence(page, info, "history-A");
    });
  });
  test("TC_S07_02 admin searches unsaved number after a valid order", async ({
    browser,
  }, info) => {
    const a = await createOwnedOrder(browser, info);
    const r = await rolePage(browser, "reception");
    let missing: string;
    try {
      missing = await generatedNumber(r.page);
    } finally {
      await r.context.close();
    }
    expect(missing).not.toBe(a.labNumber);
    await recordFixture(info, { existing: a.labNumber, missing });
    await asAdmin(browser, info, async (page) => {
      await verifyHistory(page, a.labNumber, a.actor);
      await evidence(page, info, "before-clear");
      const empty = await searchAudit(page, missing);
      expect(empty ?? []).toEqual([]);
      await expect(
        page.getByText("Invalid Accession Number", { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("table").locator("tbody tr")).toHaveCount(0);
      for (const value of [a.labNumber, a.actor, a.patient.nationalId])
        await expect(resultArea(page)).not.toContainText(value);
      await evidence(page, info, "after-clear");
    });
  });
  // OEGlobal_AdminManual_2024.md: Audit Trail should be able to view history.
  test("TC_S07_03 Audit Trail alone can read order history", async ({
    browser,
  }, info) => {
    const a = await createOwnedOrder(browser, info);
    await recordFixture(info, { sampleA: a.labNumber });
    const { page, context } = await rolePage(browser, "audit");
    try {
      await openReport(page, info);
      await verifyHistory(page, a.labNumber, a.actor);
      await evidence(page, info, "audit-history");
    } finally {
      await context.close();
    }
  });
  test("TC_S07_04 Results has no Audit Trail menu", async ({
    browser,
  }, info) => {
    const { page, context } = await rolePage(browser, "results");
    try {
      const nav = await openQms(page);
      await expect(nav.getByText("Audit Trail", { exact: true })).toBeHidden();
      await expect(nav.getByText("Order Events", { exact: true })).toBeHidden();
      await evidence(page, info, "results-menu");
    } finally {
      await context.close();
    }
  });
});
