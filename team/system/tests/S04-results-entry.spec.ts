import { test, expect, type Page } from "@playwright/test";
import { csrf, evidence, loginAs, rolePage } from "../support/ui";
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

  test("TC_S04_03 Results không sửa được kết quả đã duyệt, giá trị và trạng thái cũ giữ nguyên", async ({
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

    // Tested action: try to change the official value to 20 as the ordinary Results role.
    const edit = finalRow.getByRole("button", { name: "Edit", exact: true });
    let attempted = false;
    if ((await edit.count()) > 0) {
      await edit.click();
      if ((await resultInput(page).count()) > 0) {
        await resultInput(page).fill("20");
        const posted = page.waitForResponse(
          (r) =>
            r.url().includes("/rest/results-entry/analysis/") &&
            r.request().method() === "POST",
        );
        await finalRow
          .getByRole("button", { name: "Save", exact: true })
          .click();
        const response = await posted;
        attempted = true;
        await info.attach("edit-attempt.json", {
          body: JSON.stringify({ status: response.status() }),
          contentType: "application/json",
        });
      }
    }
    await info.attach("edit-attempt-reached-save.txt", {
      body: String(attempted),
      contentType: "text/plain",
    });

    // The official value and status must be exactly as they were.
    const reopened = await openResultRow(page, fx.labNumber);
    await evidence(page, info, "final-result-after-edit-attempt");
    await expect(reopened).toContainText("15.00");
    await expect(reopened).toContainText(FINAL);
    const after = await readWorklistRow(page, fx.labNumber);
    expect(Number(after.rawResultValue)).toBe(15);
    expect(after.analysisStatusId).toBe(before.analysisStatusId);
  });

  test("TC_S04_04 Reception không mở được trang nhập kết quả và không ghi được giá trị", async ({
    browser,
  }, info) => {
    const fx = await createAwaitingResultOrder(browser, info);
    const results = await rolePage(browser, "results");
    const reception = await rolePage(browser, "reception");
    try {
      // Valid write payload for this order, captured from the Results UI but never sent:
      // the request is aborted in the browser, so Results itself writes nothing.
      let captured: { url: string; data: unknown } | null = null;
      await results.page.route(
        "**/rest/results-entry/analysis/*/result",
        async (route) => {
          captured = {
            url: route.request().url(),
            data: route.request().postDataJSON(),
          };
          await route.abort();
        },
      );
      const row = await openResultRow(results.page, fx.labNumber);
      await expect(row).toContainText(NOT_STARTED);
      const before = await readWorklistRow(results.page, fx.labNumber);
      await resultInput(results.page).fill("15");
      await row.getByRole("button", { name: "Save", exact: true }).click();
      await expect.poll(() => captured).not.toBeNull();
      await results.page.unroute("**/rest/results-entry/analysis/*/result");
      expect(
        (await readWorklistRow(results.page, fx.labNumber)).rawResultValue ??
          "",
      ).toBe("");
      await recordFixture(info, {
        labNumber: fx.labNumber,
        analysisId: before.analysisId,
        attemptedValue: "15",
      });

      // Reception opens the Results page: refused.
      await reception.page.goto("/Results", { waitUntil: "domcontentloaded" });
      await expect(
        reception.page.getByText("Access Denied", { exact: true }),
      ).toBeVisible();
      await expect(reception.page.locator("#unifiedResultsSearch")).toHaveCount(
        0,
      );
      await evidence(reception.page, info, "reception-results-denied");

      // Reception replays the same valid write with its own session: refused.
      const sent = captured as unknown as { url: string; data: unknown };
      const attempt = await reception.page.request.post(sent.url, {
        headers: { "X-CSRF-Token": await csrf(reception.page) },
        data: sent.data as object,
      });
      await info.attach("authorization-check.json", {
        body: JSON.stringify(
          { status: attempt.status(), labNumber: fx.labNumber },
          null,
          2,
        ),
        contentType: "application/json",
      });
      expect(
        [401, 403],
        "valid write must be refused by authorization",
      ).toContain(attempt.status());

      // Nothing was written.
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
