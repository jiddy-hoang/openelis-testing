import {
  generatePatientReport,
  openValidation,
  releaseOneThroughUI,
} from "../support/revalidation";
import { test, expect, type Page } from "@playwright/test";
import { evidence, loginAs, rolePage } from "../support/ui";
import { recordFixture } from "../support/orders";
import {
  createAwaitingResultOrder,
  openResultRow,
  readWorklistRow,
  releaseThroughValidation,
  resultInput,
  saveValue,
} from "../support/results";

// US04 is owned by Role "results" (Results at lab unit Hematology). The numeric test is
// Hemoglobin on Whole Blood (reference range 12.00 - 16.00 g/dl), created by Reception.
const SAVED = "Successfully saved";
const NOT_STARTED = "Not started";
const TECH_ACCEPTED = "Accepted by technician";
const FINAL = "Results final";

async function expectNotice(page: Page, text: string) {
  await expect(
    page
      .locator(".cds--actionable-notification, .cds--toast-notification")
      .filter({ hasText: text }),
  ).toBeVisible();
}

test.describe("US04 nhập và lưu kết quả @uyen", () => {
  test("TC_S04_01 lưu kết quả 15 hợp lệ và mở lại đúng mẫu, chưa được duyệt", async ({
    page,
    browser,
  }, info) => {
    const fx = await createAwaitingResultOrder(browser, info);
    await loginAs(page, "results");

    // Precondition proven through the product: this order is awaiting its first result.
    const row = await openResultRow(page, fx.labNumber);
    await expect(row).toContainText("Hemoglobin");
    await expect(row).toContainText(NOT_STARTED);
    const before = await readWorklistRow(page, fx.labNumber);
    expect(before.rawResultValue ?? "").toBe("");

    const { response } = await saveValue(page, fx.labNumber, "15");
    expect(response.status()).toBe(200);
    await expectNotice(page, SAVED);
    await expect(row).toContainText("15.00");
    await expect(row).toContainText(TECH_ACCEPTED);
    await evidence(page, info, "result-saved");

    // Open it again from scratch: same sample, same test, same value, not approved.
    const reopened = await openResultRow(page, fx.labNumber);
    await expect(reopened).toContainText("Hemoglobin");
    await expect(reopened).toContainText("15.00");
    await expect(reopened).toContainText(TECH_ACCEPTED);
    await expect(reopened).not.toContainText(FINAL);
    const after = await readWorklistRow(page, fx.labNumber);
    expect(after.analysisId).toBe(before.analysisId);
    expect(after.testId).toBe("15");
    expect(Number(after.rawResultValue)).toBe(15);
    expect(after.analysisStatusId).not.toBe(before.analysisStatusId);
    await recordFixture(info, {
      labNumber: fx.labNumber,
      analysisId: after.analysisId,
      statusBefore: before.analysisStatusId,
      statusAfter: after.analysisStatusId,
    });
    await evidence(page, info, "result-reopened");

    // Not approved: Validation still has it waiting rather than released.
    const validation = await rolePage(browser, "validation");
    try {
      await validation.page.goto("/ResultValidation?type=routine&test=", {
        waitUntil: "domcontentloaded",
      });
      await validation.page.locator("#validationSearch").fill(fx.labNumber);
      await validation.page.locator("#validationSearch").press("Enter");
      await expect(
        validation.page.getByRole("row").filter({ hasText: fx.labNumber }),
      ).toBeVisible();
      await expect(
        validation.page.getByRole("button", { name: "Release all clear (1)" }),
      ).toBeVisible();
    } finally {
      await validation.context.close();
    }
  });

  test("TC_S04_02 nhập abc vào xét nghiệm số bị báo không hợp lệ và không được lưu", async ({
    page,
    browser,
  }, info) => {
    const fx = await createAwaitingResultOrder(browser, info);
    await loginAs(page, "results");
    const before = await (async () => {
      await openResultRow(page, fx.labNumber);
      return readWorklistRow(page, fx.labNumber);
    })();
    expect(before.rawResultValue ?? "").toBe("");

    const { row, response } = await saveValue(page, fx.labNumber, "abc");
    expect(response.status()).toBe(400);
    await expectNotice(page, "abc is not a number");
    await expect(row).toContainText(NOT_STARTED);
    await evidence(page, info, "invalid-value-refused");

    const reopened = await openResultRow(page, fx.labNumber);
    await expect(reopened).toContainText(NOT_STARTED);
    await expect(reopened).not.toContainText("abc");
    await expect(resultInput(page)).toHaveValue("");
    const after = await readWorklistRow(page, fx.labNumber);
    expect(after.rawResultValue ?? "").toBe("");
    expect(after.analysisStatusId).toBe(before.analysisStatusId);
    await recordFixture(info, {
      labNumber: fx.labNumber,
      analysisId: after.analysisId,
      attemptedValue: "abc",
    });
  });

  test("TC_S04_03 Kết quả sửa từ 15 thành 20 chỉ xuất hiện trên báo cáo sau khi duyệt lại", async ({
    page,
    browser,
  }, info) => {
    // Preconditions (not the tested action): a private result saved by Results and
    // released by Validation, so it is an official, finalized result.
    const fx = await createAwaitingResultOrder(browser, info);
    await loginAs(page, "results");
    const seeded = await saveValue(page, fx.labNumber, "15");
    expect(seeded.response.status()).toBe(200);
    await releaseThroughValidation(browser, fx.labNumber);

    const finalRow = await openResultRow(page, fx.labNumber);
    await expect(finalRow).toContainText(FINAL);
    await expect(finalRow).toContainText("15.00");
    const before = await readWorklistRow(page, fx.labNumber);
    expect(Number(before.rawResultValue)).toBe(15);
    await recordFixture(info, {
      labNumber: fx.labNumber,
      analysisId: before.analysisId,
      finalStatusId: before.analysisStatusId,
    });
    await evidence(page, info, "final-result-before-edit");

    await finalRow.getByRole("button", { name: "Edit", exact: true }).click();
    await resultInput(page).fill("20");
    const [saved] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r
            .url()
            .includes(
              "/rest/results-entry/analysis/" + before.analysisId + "/result",
            ) && r.request().method() === "POST",
      ),
      finalRow.getByRole("button", { name: "Save", exact: true }).click(),
    ]);
    expect(saved.status()).toBe(200);
    const checkResult = async (status: string) => {
      const row = await openResultRow(page, fx.labNumber);
      await expect(row).toContainText("20.00");
      await expect(row).toContainText(status);
      const stored = await readWorklistRow(page, fx.labNumber);
      expect(stored.analysisId).toBe(before.analysisId);
      expect(Number(stored.rawResultValue)).toBe(20);
      return stored.analysisStatusId;
    };
    const pending = await checkResult(TECH_ACCEPTED);
    expect(pending).not.toBe(before.analysisStatusId);
    await evidence(page, info, "pending-after-edit");
    const reports = await rolePage(browser, "reports");
    const validator = await rolePage(browser, "validation");
    try {
      await openValidation(validator.page, fx.labNumber);
      const item = validator.page
        .getByRole("row")
        .filter({ hasText: fx.labNumber });
      await expect(item).toContainText("20.00");
      await evidence(validator.page, info, "awaiting-review");
      const first = await generatePatientReport(
        reports.page,
        info,
        fx.labNumber,
        "pending",
      );
      expect(first.text).toContain(fx.labNumber);
      expect(first.text).toMatch(/Hemoglobin.{0,70}Awaiting validation/i);
      expect(first.text).not.toMatch(/\b20\.00\b/);
      const response = await releaseOneThroughUI(validator.page);
      expect(response.status()).toBe(200);
      await expect(item).toHaveCount(0);
      expect(await checkResult(FINAL)).toBe(before.analysisStatusId);
      await evidence(page, info, "final-after-review");
      const last = await generatePatientReport(
        reports.page,
        info,
        fx.labNumber,
        "approved",
      );
      expect(last.text).toContain(fx.labNumber);
      expect(last.text).toMatch(/Hemoglobin.{0,70}\b20\.00\b/i);
      expect(last.text).not.toMatch(/Awaiting validation/i);
      console.log(
        "S04_REVIEW",
        JSON.stringify({
          lab: fx.labNumber,
          analysis: before.analysisId,
          initial: 15,
          edited: 20,
          pendingStatus: pending,
          finalStatus: before.analysisStatusId,
          reportBefore: "Awaiting validation",
          reportAfter: "20.00",
        }),
      );
    } finally {
      await validator.context.close();
      await reports.context.close();
    }
  });

  test("TC_S04_04 Reception không mở được Results Entry", async ({
    browser,
  }, info) => {
    const fx = await createAwaitingResultOrder(browser, info);
    const results = await rolePage(browser, "results");
    const reception = await rolePage(browser, "reception");
    try {
      await openResultRow(results.page, fx.labNumber);
      const before = await readWorklistRow(results.page, fx.labNumber);
      expect(before.rawResultValue ?? "").toBe("");
      const nav = reception.page.getByRole("navigation", {
        name: "Side navigation",
      });
      await nav.getByRole("button", { name: "Results", exact: true }).click();
      await nav
        .getByRole("link", { name: "Results Entry", exact: true })
        .click();
      await expect(
        reception.page.getByRole("heading", {
          name: "Access Denied",
          exact: true,
        }),
      ).toBeVisible();
      await evidence(reception.page, info, "restricted-ui");
      const reopened = await openResultRow(results.page, fx.labNumber);
      await expect(reopened).toContainText(NOT_STARTED);
      await expect(resultInput(results.page)).toHaveValue("");
      const after = await readWorklistRow(results.page, fx.labNumber);
      expect(after.rawResultValue ?? "").toBe("");
      expect(after.analysisStatusId).toBe(before.analysisStatusId);
    } finally {
      await reception.context.close();
      await results.context.close();
    }
  });
});
