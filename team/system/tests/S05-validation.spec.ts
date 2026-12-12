import { test, expect } from "@playwright/test";
import { evidence, rolePage } from "../support/ui";
import { recordFixture } from "../support/orders";
import {
  ABNORMAL_VALUE,
  NORMAL_VALUE,
  attachJson,
  describeResponse,
  openValidation,
  postRelease,
  prepareAwaitingValidation,
  queueResponse,
  queueRows,
  releaseOneThroughUI,
  VALIDATION,
} from "../support/van";

test.describe.configure({ timeout: 300_000 });

test.describe("US05 Validation duyệt và từ chối kết quả @van", () => {
  test("TC_S05_01 duyệt riêng một kết quả hợp lệ", async ({
    browser,
  }, info) => {
    const target = await prepareAwaitingValidation(browser, info, NORMAL_VALUE);
    const control = await prepareAwaitingValidation(
      browser,
      info,
      NORMAL_VALUE,
    );
    const validation = await rolePage(browser, "validation");
    try {
      await openValidation(validation.page, target.labNumber);
      await expect(
        validation.page.getByText(target.labNumber).first(),
      ).toBeVisible();
      const before = await queueRows(validation.page, target.labNumber);
      expect(before).toHaveLength(1);
      expect(String(before[0].analysisId)).toBe(target.analysisId);
      await evidence(validation.page, info, "before-release");

      const response = await releaseOneThroughUI(validation.page);
      expect(response.status(), (await response.text()).slice(0, 300)).toBe(
        200,
      );
      await attachJson(info, "release-response.json", await response.json());
      await evidence(validation.page, info, "after-release");

      expect(
        await queueRows(validation.page, target.labNumber),
        "the released analysis is no longer awaiting validation",
      ).toHaveLength(0);
      const untouched = await queueRows(validation.page, control.labNumber);
      expect(untouched, "the control sample is not changed").toHaveLength(1);
      expect(String(untouched[0].analysisId)).toBe(control.analysisId);
    } finally {
      await validation.context.close();
    }
  });

  test("TC_S05_02 duyệt hàng loạt chỉ nhóm Clear, nhóm bị chặn vẫn chờ", async ({
    browser,
  }, info) => {
    const clear = await prepareAwaitingValidation(browser, info, NORMAL_VALUE);
    const blocked = await prepareAwaitingValidation(
      browser,
      info,
      ABNORMAL_VALUE,
    );
    const [low, high] = [clear.labNumber, blocked.labNumber].sort();
    await recordFixture(info, {
      range: `${low}..${high}`,
      clear: clear.labNumber,
      blocked: blocked.labNumber,
      expected: "bulk releases only the clear sample",
    });
    const validation = await rolePage(browser, "validation");
    try {
      await openValidation(validation.page, `${low}..${high}`);
      await expect(validation.page.getByText("Clear: 1")).toBeVisible();
      await expect(validation.page.getByText("Needs review: 1")).toBeVisible();
      await evidence(validation.page, info, "bulk-before");

      await validation.page
        .getByRole("button", { name: /^Release all clear \(\d+\)$/ })
        .first()
        .click();
      const modal = validation.page
        .locator('[role="dialog"]')
        .filter({ hasText: "Release all clear results" });
      await expect(modal).toBeVisible();
      await expect(modal).toContainText("Release all clear results");
      await expect(modal).toContainText(clear.labNumber);
      await expect(modal).not.toContainText(blocked.labNumber);
      await evidence(validation.page, info, "bulk-modal");

      const posted = validation.page.waitForResponse(
        (r) =>
          r.url().includes("/rest/AccessionValidation/release-clear") &&
          r.request().method() === "POST",
      );
      await modal
        .getByRole("button", { name: /^Release all clear \(\d+\)$/ })
        .click();
      const response = await posted;
      expect(response.status(), (await response.text()).slice(0, 300)).toBe(
        200,
      );
      const body = await response.json();
      await attachJson(info, "release-clear-response.json", body);
      expect(body.released).toHaveLength(1);
      expect(body.skipped ?? []).toHaveLength(0);

      expect(await queueRows(validation.page, clear.labNumber)).toHaveLength(0);
      const stillWaiting = await queueRows(validation.page, blocked.labNumber);
      expect(
        stillWaiting,
        "the abnormal result still awaits review",
      ).toHaveLength(1);
      expect(String(stillWaiting[0].analysisId)).toBe(blocked.analysisId);
      await evidence(validation.page, info, "bulk-after");
    } finally {
      await validation.context.close();
    }
  });

  test("TC_S05_03 dữ liệu đã đổi sau khi tải trang bị từ chối (stale)", async ({
    browser,
  }, info) => {
    const target = await prepareAwaitingValidation(browser, info, NORMAL_VALUE);
    const validator = await rolePage(browser, "validation");
    const editor = await rolePage(browser, "results");
    try {
      // Session A loads the row and keeps the page open (its version is fixed now).
      await openValidation(validator.page, target.labNumber);
      await validator.page.getByRole("button", { name: "Expand Row" }).click();
      const originalToken = (
        await queueRows(validator.page, target.labNumber)
      )[0].analysisLastupdated;

      // Session B changes the same analysis.
      await editor.page.goto("/Results", { waitUntil: "domcontentloaded" });
      await editor.page.locator("#unifiedResultsSearch").fill(target.labNumber);
      await editor.page
        .getByRole("button", { name: "Load results", exact: true })
        .click();
      await editor.page
        .getByRole("button", { name: "Edit", exact: true })
        .click();
      const input = editor.page.locator(
        'input[id^="unifiedResultValue-"][id$="-primary"]',
      );
      await input.fill("13.2");
      const saved = editor.page.waitForResponse(
        (r) =>
          r.url().includes("/rest/results-entry/analysis/") &&
          r.request().method() === "POST",
      );
      await editor.page
        .getByRole("button", { name: "Save", exact: true })
        .click();
      expect((await saved).status()).toBe(200);
      await evidence(editor.page, info, "other-session-changed-result");

      const changed = (await queueRows(validator.page, target.labNumber))[0];
      await attachJson(info, "version-tokens.json", {
        openedByA: originalToken,
        currentOnServer: changed.analysisLastupdated,
      });
      expect(
        String(changed.analysisLastupdated),
        "session B must have changed the analysis version",
      ).not.toBe(String(originalToken));

      // Session A releases from the old page.
      const posted = validator.page.waitForResponse(
        (r) =>
          /\/rest\/AccessionValidation(\/|\?|$)/.test(r.url()) &&
          r.request().method() === "POST",
      );
      await validator.page
        .getByRole("button", { name: "Validate & release", exact: true })
        .click();
      const response = await posted;
      const text = await response.text();
      await attachJson(info, "stale-response.json", {
        status: response.status(),
        body: text.slice(0, 500),
      });
      await evidence(validator.page, info, "stale-rejected");
      expect(response.status(), text.slice(0, 300)).toBe(409);
      expect(text).toContain("stale");

      const after = await queueRows(validator.page, target.labNumber);
      expect(after, "the analysis is still awaiting validation").toHaveLength(
        1,
      );
      expect(parseFloat(String(after[0].result))).toBeCloseTo(13.2, 1);
    } finally {
      await editor.context.close();
      await validator.context.close();
    }
  });

  test("TC_S05_04 Results không được duyệt kết quả", async ({
    browser,
  }, info) => {
    const target = await prepareAwaitingValidation(browser, info, NORMAL_VALUE);
    const validation = await rolePage(browser, "validation");
    const results = await rolePage(browser, "results");
    try {
      const rows = await queueRows(validation.page, target.labNumber);
      expect(rows).toHaveLength(1);
      const payload = { ...rows[0] };

      // Direct URL
      await results.page.goto(VALIDATION, { waitUntil: "domcontentloaded" });
      await evidence(results.page, info, "results-opens-validation-url");
      await expect(results.page.getByText(target.labNumber)).toHaveCount(0);
      await expect(
        results.page.getByRole("button", { name: "Validate & release" }),
      ).toHaveCount(0);

      // Backend request with a payload that Validation can use
      const denied = await postRelease(
        results.page,
        target.analysisId,
        payload,
      );
      const deniedInfo = await describeResponse(denied);
      const awaitingAfter = (await queueRows(validation.page, target.labNumber))
        .length;
      await attachJson(info, "authorization-check.json", {
        ...deniedInfo,
        analysisId: target.analysisId,
        awaitingValidationAfterAttempt: awaitingAfter,
      });
      expect
        .soft(
          [401, 403],
          "A valid release by a Results account must be refused",
        )
        .toContain(denied.status());
      expect
        .soft(awaitingAfter, "the analysis is unchanged after the refusal")
        .toBe(1);

      // Independent control: the same payload is accepted for Validation
      // (only meaningful while the analysis is still awaiting validation).
      if (awaitingAfter === 1) {
        const control = await postRelease(
          validation.page,
          target.analysisId,
          payload,
        );
        expect(control.status(), (await control.text()).slice(0, 300)).toBe(
          200,
        );
        expect(await queueRows(validation.page, target.labNumber)).toHaveLength(
          0,
        );
      }
    } finally {
      await results.context.close();
      await validation.context.close();
    }
  });

  test("TC_S05_05 Validation của lab unit khác không thấy và không duyệt được", async ({
    browser,
  }, info) => {
    const target = await prepareAwaitingValidation(browser, info, NORMAL_VALUE);
    const owner = await rolePage(browser, "validation");
    const other = await rolePage(browser, "validation_other");
    try {
      const rows = await queueRows(owner.page, target.labNumber);
      expect(rows).toHaveLength(1);
      const payload = { ...rows[0] };

      await openValidation(other.page, target.labNumber);
      await evidence(other.page, info, "other-lab-unit-search");
      await expect(other.page.getByText(target.labNumber)).toHaveCount(0);
      await expect(
        other.page.getByRole("button", { name: "Expand Row" }),
      ).toHaveCount(0);

      const queue = await queueResponse(other.page, target.labNumber);
      if (queue.status() === 200) {
        const body = await queue.json();
        expect(body.resultList ?? body.rows ?? []).toHaveLength(0);
      } else {
        expect([401, 403, 404]).toContain(queue.status());
      }

      const denied = await postRelease(other.page, target.analysisId, payload);
      const deniedInfo = await describeResponse(denied);
      const awaitingAfter = (await queueRows(owner.page, target.labNumber))
        .length;
      await attachJson(info, "authorization-check.json", {
        queueStatus: queue.status(),
        ...deniedInfo,
        analysisId: target.analysisId,
        awaitingValidationAfterAttempt: awaitingAfter,
      });
      expect
        .soft(
          [401, 403, 404],
          "A release from another lab unit must be refused",
        )
        .toContain(denied.status());
      expect
        .soft(awaitingAfter, "the analysis is unchanged after the refusal")
        .toBe(1);

      if (awaitingAfter === 1) {
        const control = await postRelease(
          owner.page,
          target.analysisId,
          payload,
        );
        expect(control.status(), (await control.text()).slice(0, 300)).toBe(
          200,
        );
      }
    } finally {
      await other.context.close();
      await owner.context.close();
    }
  });
});
