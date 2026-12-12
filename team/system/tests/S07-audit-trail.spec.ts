import {
  test,
  expect,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { account } from "../support/accounts";
import { API, evidence, rolePage } from "../support/ui";
import {
  createOrderThroughUI,
  generatedNumber,
  recordFixture,
} from "../support/orders";

// US07 - Tra cuu lich su thay doi (Audit Trail).
// Expected (yeu cau nhom xac lap, khong co SRS): Role Audit Trail xem duoc lich
// su cua mot mau. Khong doi Expected cho khop ket qua chay.
// Khong cap them Global Administrator cho tai khoan han che. "admin" chi duoc
// dung de DOC LAI du lieu doi chung (chan doan), khong dung de thay the Role
// bi chan. Ket qua doi chung duoc ghi lai, khong lam dung ca neu that bai.

const AUDIT_URL = "/qa/qms/audit-trail?type=order";
const AUDIT_API = API + "/rest/AuditTrailReport";

// Locator theo giao dien that cua trang Audit Trail (man hinh st_admin):
// o nhap "Lab No", nut "View Report", bang Time/Item/Action/Identifier/User/
// Old Value/New Value. Neu getByRole khong khop, thu page.locator("input").first().
const searchInput = (page: Page) =>
  page.getByRole("textbox", { name: "Lab No" });
const searchButton = (page: Page) =>
  page.getByRole("button", { name: "View Report", exact: true });
const resultArea = (page: Page) => page.locator("body");

type Row = Record<string, unknown>;
type Control = { status: number; log: Row[] | null };

async function createOwnedOrder(browser: Browser, info: TestInfo) {
  const reception = await rolePage(browser, "reception");
  try {
    const order = await createOrderThroughUI(reception.page, info);
    console.log("OWNED_ORDER", order.labNumber, order.patient.nationalId);
    return order;
  } finally {
    await reception.context.close();
  }
}

// Doi chung chan doan: doc lich su cua mau bang admin. Khong throw khi khong
// doc duoc; ghi ma tra ve de lam bang chung.
async function controlLog(
  browser: Browser,
  labNumber: string,
  info: TestInfo,
): Promise<Control> {
  const admin = await rolePage(browser, "admin");
  try {
    const response = await admin.page.request.get(AUDIT_API, {
      params: { accessionNumber: labNumber },
    });
    const status = response.status();
    const text = await response.text();
    console.log(
      "CONTROL_READBACK",
      JSON.stringify({ labNumber, status, bodyPreview: text.slice(0, 300) }),
    );
    await info.attach(`control-readback-${labNumber}.json`, {
      body: JSON.stringify(
        { labNumber, status, bodyPreview: text.slice(0, 300) },
        null,
        2,
      ),
      contentType: "application/json",
    });
    if (status !== 200) return { status, log: null };
    return { status, log: (JSON.parse(text).log ?? []) as Row[] };
  } finally {
    await admin.context.close();
  }
}

const ms = (v: unknown) =>
  typeof v === "number" ? v : Date.parse(String(v).replace(" ", "T"));

async function searchAudit(page: Page, labNumber: string) {
  await searchInput(page).fill(labNumber);
  await searchButton(page).click();
}

test.describe("US07 Audit Trail tra cuu lich su @tung", () => {
  test("TC_S07_01 lich su dung mau, dung nguoi sua, khong lan mau doi chung", async ({
    browser,
  }, info) => {
    const a = await createOwnedOrder(browser, info);
    const b = await createOwnedOrder(browser, info);
    await recordFixture(info, {
      sampleA: a.labNumber,
      controlSampleB: b.labNumber,
      patientA: a.patientId,
      patientB: b.patientId,
    });

    const control = await controlLog(browser, a.labNumber, info);
    const receptionUser = account("reception").username;
    if (control.log) {
      expect(
        control.log.length,
        "fixture must have audit rows",
      ).toBeGreaterThan(0);
      const times = control.log.map((r) => ms(r.timeStamp));
      expect(times.every((t) => !Number.isNaN(t))).toBe(true);
      const asc = times.every((t, i) => i === 0 || times[i - 1] <= t);
      const desc = times.every((t, i) => i === 0 || times[i - 1] >= t);
      expect(asc || desc, "audit rows are time-ordered").toBe(true);
      const serialized = JSON.stringify(control.log);
      expect(serialized).not.toContain(b.labNumber);
      expect(serialized).not.toContain(b.patient.nationalId);
      expect(
        control.log.some((r) => String(r.user ?? "").includes(receptionUser)),
        "audit row names the creating user",
      ).toBe(true);
    }

    // Thao tac dang kiem tra: Audit Trail role.
    const audit = await rolePage(browser, "audit");
    try {
      const api = await audit.page.request.get(AUDIT_API, {
        params: { accessionNumber: a.labNumber },
      });
      await info.attach("audit-role-api-check.json", {
        body: JSON.stringify({ status: api.status() }, null, 2),
        contentType: "application/json",
      });
      console.log("AUDIT_ROLE_API_STATUS", api.status());
      expect.soft(api.status(), "st_audit API read").toBe(200);

      await audit.page.goto(AUDIT_URL, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      try {
        await expect(
          searchInput(audit.page),
          "Audit Trail page must open for st_audit (Access Denied otherwise)",
        ).toBeVisible({ timeout: 15_000 });
      } finally {
        await evidence(audit.page, info, "audit-page-as-audit-role");
      }
      await searchAudit(audit.page, a.labNumber);
      const area = resultArea(audit.page);
      await expect(area).toContainText(receptionUser);
      await expect(area).not.toContainText(b.labNumber);
      await expect(area).not.toContainText(b.patient.nationalId);
      // TODO(Tung): doi chieu thu tu hang tren UI voi thu tu thoi gian.
      await evidence(audit.page, info, "audit-history-sample-a");
    } finally {
      await audit.context.close();
    }
  });

  test("TC_S07_02 ma khong co lich su, khong hien lai ket qua lan truoc", async ({
    browser,
  }, info) => {
    const a = await createOwnedOrder(browser, info);
    const reception = await rolePage(browser, "reception");
    let missing: string;
    try {
      // Ma dung dinh dang da sinh nhung khong luu mau.
      missing = await generatedNumber(reception.page);
    } finally {
      await reception.context.close();
    }
    await recordFixture(info, { existing: a.labNumber, missing });

    const ctlMissing = await controlLog(browser, missing, info);
    if (ctlMissing.log) {
      expect(
        ctlMissing.log,
        "control: no history for unsaved number",
      ).toHaveLength(0);
    }
    await controlLog(browser, a.labNumber, info);

    const audit = await rolePage(browser, "audit");
    try {
      await audit.page.goto(AUDIT_URL, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      try {
        await expect(
          searchInput(audit.page),
          "Audit Trail page must open for st_audit (Access Denied otherwise)",
        ).toBeVisible({ timeout: 15_000 });
      } finally {
        await evidence(audit.page, info, "audit-page-as-audit-role");
      }
      await searchAudit(audit.page, a.labNumber);
      await expect(resultArea(audit.page)).toContainText(
        account("reception").username,
      );
      await searchAudit(audit.page, missing);
      const area = resultArea(audit.page);
      await expect(area).not.toContainText(a.labNumber);
      await expect(area).not.toContainText(a.patient.nationalId);
      // TODO(Tung): assert thong bao rong/khong tim thay thuc te cua UI.
      await evidence(audit.page, info, "audit-no-history");
    } finally {
      await audit.context.close();
    }
  });

  test("TC_S07_03 Results khong doc/xuat duoc lich su", async ({
    browser,
  }, info) => {
    const a = await createOwnedOrder(browser, info);
    await recordFixture(info, { sampleA: a.labNumber, patientA: a.patientId });
    // Chi ghi nhan: neu st_admin cung khong doc duoc thi viec Results bi chan
    // khong chung minh duoc tinh chon loc theo Role; ghi vao PR.
    await controlLog(browser, a.labNumber, info);

    const results = await rolePage(browser, "results");
    try {
      await results.page.goto(AUDIT_URL, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      await expect(
        results.page.getByText("Access Denied", { exact: true }),
      ).toBeVisible();
      await expect(searchInput(results.page)).toHaveCount(0);
      await evidence(results.page, info, "results-audit-denied");

      const checks: Record<string, number> = {};
      for (const suffix of ["", "/exportCsv", "/exportPdf"]) {
        const response = await results.page.request.get(AUDIT_API + suffix, {
          params: { accessionNumber: a.labNumber },
        });
        checks[suffix || "/view"] = response.status();
        const body = await response.text();
        expect(
          body,
          `${suffix || "/view"} must not leak history`,
        ).not.toContain(a.labNumber);
        expect(body).not.toContain(a.patient.nationalId);
        expect(
          [401, 403],
          `${suffix || "/view"} must be refused by authorization`,
        ).toContain(response.status());
      }
      console.log("RESULTS_ROLE_CHECKS", JSON.stringify(checks));
      await info.attach("authorization-check.json", {
        body: JSON.stringify({ labNumber: a.labNumber, checks }, null, 2),
        contentType: "application/json",
      });
    } finally {
      await results.context.close();
    }
  });
});
