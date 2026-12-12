import { test, expect } from "@playwright/test";
import { evidence, rolePage } from "../support/ui";
import { createOrderThroughUI, recordFixture } from "../support/orders";
import {
  attachJson,
  describeResponse,
  enterResultThroughUI,
  generatePatientReport,
  openValidation,
  postRelease,
  prepareSamplesThroughUI,
  queueRows,
  releaseOneThroughUI,
} from "../support/van";

test.describe.configure({ timeout: 480_000 });

const VALUE = "14.8";

test.describe("US12 hành trình Reception đến Reports @van", () => {
  test("TC_S12_01 một mẫu đi hết Reception, Results, Validation, Reports", async ({
    browser,
  }, info) => {
    const reception = await rolePage(browser, "reception");
    const results = await rolePage(browser, "results");
    const validation = await rolePage(browser, "validation");
    const reports = await rolePage(browser, "reports");
    try {
      // 1. Reception creates the order.
      const order = await createOrderThroughUI(reception.page, info);
      await prepareSamplesThroughUI(reception.page, info, order.labNumber);
      await recordFixture(info, {
        journey: "S12_01",
        labNumber: order.labNumber,
        patientId: order.patientId,
      });

      // 2. Results enters the value.
      const { analysisId } = await enterResultThroughUI(
        results.page,
        order.labNumber,
        VALUE,
      );
      await evidence(results.page, info, "results-saved");

      // 3. Validation sees the same sample and releases it.
      await openValidation(validation.page, order.labNumber);
      await expect(
        validation.page.getByText(order.labNumber).first(),
      ).toBeVisible();
      const rows = await queueRows(validation.page, order.labNumber);
      expect(rows).toHaveLength(1);
      expect(String(rows[0].analysisId)).toBe(analysisId);
      const released = await releaseOneThroughUI(validation.page);
      expect(released.status(), (await released.text()).slice(0, 300)).toBe(
        200,
      );
      expect(await queueRows(validation.page, order.labNumber)).toHaveLength(0);
      await evidence(validation.page, info, "validation-released");

      // 4. Reports prints the validated result of the same patient.
      const pdf = await generatePatientReport(
        reports.page,
        info,
        order.labNumber,
        "journey",
      );
      expect(pdf.text).toContain(order.labNumber);
      expect(pdf.text).toMatch(/14\.8/);
      expect(pdf.text.toUpperCase()).toContain(
        order.patient.lastName.toUpperCase(),
      );
      expect(pdf.text).not.toMatch(/partial report/i);
      await evidence(reports.page, info, "journey-report");
    } finally {
      await reports.context.close();
      await validation.context.close();
      await results.context.close();
      await reception.context.close();
    }
  });

  test("TC_S12_02 chuyển giao sai quyền bị chặn, hành trình đúng quyền vẫn xong", async ({
    browser,
  }, info) => {
    const reception = await rolePage(browser, "reception");
    const results = await rolePage(browser, "results");
    const validation = await rolePage(browser, "validation");
    const reports = await rolePage(browser, "reports");
    try {
      const order = await createOrderThroughUI(reception.page, info);
      await prepareSamplesThroughUI(reception.page, info, order.labNumber);
      const { analysisId } = await enterResultThroughUI(
        results.page,
        order.labNumber,
        VALUE,
      );
      await recordFixture(info, {
        journey: "S12_02",
        labNumber: order.labNumber,
        analysisId,
      });

      // The Results account tries to take the Validation step.
      const rows = await queueRows(validation.page, order.labNumber);
      expect(rows).toHaveLength(1);
      const denied = await postRelease(results.page, analysisId, {
        ...rows[0],
      });
      const deniedInfo = await describeResponse(denied);
      const awaitingAfter = (await queueRows(validation.page, order.labNumber))
        .length;
      await attachJson(info, "authorization-check.json", {
        step: "Results -> Validation",
        ...deniedInfo,
        analysisId,
        awaitingValidationAfterAttempt: awaitingAfter,
      });
      expect
        .soft([401, 403], "Results must not be able to release a result")
        .toContain(denied.status());
      expect
        .soft(
          awaitingAfter,
          "the refused attempt leaves the analysis awaiting validation",
        )
        .toBe(1);
      // If the unauthorised request released the analysis, the rest of the
      // journey no longer tests the intended hand-over; the failure above
      // already records the finding.
      if (awaitingAfter !== 1) return;

      // Reports cannot show the value before Validation releases it.
      const before = await generatePatientReport(
        reports.page,
        info,
        order.labNumber,
        "before-release",
      );
      expect(before.text).toMatch(/Awaiting validation/i);
      expect(before.text).not.toMatch(/14\.8/);

      // The correct hand-over completes the journey.
      await openValidation(validation.page, order.labNumber);
      const released = await releaseOneThroughUI(validation.page);
      expect(released.status(), (await released.text()).slice(0, 300)).toBe(
        200,
      );
      const after = await generatePatientReport(
        reports.page,
        info,
        order.labNumber,
        "after-release",
      );
      expect(after.text).toMatch(/14\.8/);
      expect(after.text).not.toMatch(/Awaiting validation/i);
    } finally {
      await reports.context.close();
      await validation.context.close();
      await results.context.close();
      await reception.context.close();
    }
  });
});
