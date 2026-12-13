import { test, expect, type Page } from "@playwright/test";
import { API, evidence, loginAs, token } from "../support/ui";
import { recordFixture } from "../support/orders";
import { createSpecialtyCase } from "../support/specialty";

const DASHBOARD = "/PathologyDashboard";
const CASE_VIEW = "/PathologyCaseView/";

async function searchDashboard(page: Page, term: string) {
  const response = page.waitForResponse(
    (r) =>
      r.url().includes("/rest/pathology/dashboard?") &&
      new URL(r.url()).searchParams.get("searchTerm") === term,
  );
  await page
    .getByRole("searchbox", { name: "Search by LabNo or Family Name" })
    .fill(term);
  expect((await response).status()).toBe(200);
}

test.describe("US09 Pathologist tra cứu ca giải phẫu bệnh @trung", () => {
  test("TC_S09_01 lọc đúng mã ca, mở chi tiết và tải lại vẫn đúng", async ({
    page,
    browser,
  }, info) => {
    const target = await createSpecialtyCase(browser, info, "pathology");
    const control = await createSpecialtyCase(browser, info, "pathology");
    await loginAs(page, "pathology");
    await page.goto(DASHBOARD);
    await searchDashboard(page, target.labNumber);
    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(target.labNumber);
    await expect(rows.first()).toContainText(target.patient.lastName);
    await expect(rows.first()).toContainText("Accessioned");
    await expect(page.locator("tbody")).not.toContainText(control.labNumber);
    await evidence(page, info, "dashboard-filtered");
    await rows.first().click();
    await expect(page).toHaveURL(new RegExp(CASE_VIEW + target.caseId + "$"));
    const body = page.locator("main, #root").first();
    await expect(body).toContainText("Accession Number : " + target.labNumber);
    await expect(body).toContainText(target.patient.lastName);
    await expect(body).toContainText("Accessioned");
    await page.reload();
    await expect(body).toContainText("Accession Number : " + target.labNumber);
    await expect(body).toContainText(target.patient.lastName);
    await expect(body).not.toContainText(control.labNumber);
    await evidence(page, info, "case-reloaded");
  });

  test("TC_S09_02 mã ca và ID không tồn tại không trả ca khác", async ({
    page,
    browser,
  }, info) => {
    const seen = await createSpecialtyCase(browser, info, "pathology");
    const missing = token() + "NOMATCH";
    const missingId = "987654321";
    await recordFixture(info, {
      missing,
      missingId,
      previousSearch: seen.labNumber,
    });
    await loginAs(page, "pathology");
    await page.goto(DASHBOARD);
    // First a real hit, so a stale table would be detectable on the empty search.
    await searchDashboard(page, seen.labNumber);
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await searchDashboard(page, missing);
    await expect(page.locator("tbody tr")).toHaveCount(0);
    await expect(page.locator("tbody")).not.toContainText(seen.labNumber);
    await evidence(page, info, "dashboard-no-match");
    const api = await page.request.get(
      API + "/rest/pathology/caseView/" + missingId,
    );
    await info.attach("missing-case-response.json", {
      body: JSON.stringify({ status: api.status() }, null, 2),
      contentType: "application/json",
    });
    expect(api.status(), "a missing case must not answer as found").not.toBe(
      200,
    );
    await page.goto(CASE_VIEW + missingId);
    const body = page.locator("main, #root").first();
    await expect(body).not.toContainText("Accession Number : DEV");
    await expect(body).not.toContainText(seen.labNumber);
    await expect(page.getByText(/success/i)).toHaveCount(0);
    await evidence(page, info, "missing-case-view");
  });

  test("TC_S09_03 Cytopathologist không có quyền Pathology không đọc được ca", async ({
    page,
    browser,
  }, info) => {
    const owned = await createSpecialtyCase(browser, info, "pathology");
    await loginAs(page, "cytology");

    const nav = page.getByRole("navigation", { name: "Side navigation" });
    await expect(
      nav.getByRole("link", { name: "Cytology", exact: true }),
    ).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "Pathology", exact: true }),
    ).toBeHidden();
    await nav.getByRole("link", { name: "Cytology", exact: true }).click();
    const loaded = page.waitForResponse(
      (r) =>
        r.url().includes("/rest/cytology/dashboard?") &&
        new URL(r.url()).searchParams.get("searchTerm") === owned.labNumber,
    );
    await page
      .getByRole("searchbox", { name: "Search by LabNo or Family Name" })
      .fill(owned.labNumber);
    expect((await loaded).status()).toBe(200);
    await expect(page.locator("tbody tr")).toHaveCount(0);
    await expect(page.locator("tbody")).not.toContainText(owned.labNumber);
    await expect(page.locator("tbody")).not.toContainText(
      owned.patient.lastName,
    );
    await evidence(page, info, "restricted-ui");
  });
});
