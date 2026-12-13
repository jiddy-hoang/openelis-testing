import { test, expect } from "@playwright/test";
import { evidence, rolePage } from "../support/ui";
import {
  expectOrderAbsent,
  generatedNumber,
  recordFixture,
} from "../support/orders";
import {
  NORMAL_VALUE,
  generatePatientReport,
  prepareAwaitingValidation,
  releaseThroughValidation,
} from "../support/van";

test.describe.configure({ timeout: 300_000 });

test.describe("US06 Reports xuất báo cáo kết quả @van", () => {
  test("TC_S06_01 xuất báo cáo cho mẫu đã duyệt đúng nội dung", async ({
    browser,
  }, info) => {
    const sample = await prepareAwaitingValidation(browser, info, NORMAL_VALUE);
    await releaseThroughValidation(browser, info, sample.labNumber);
    const reports = await rolePage(browser, "reports");
    try {
      const pdf = await generatePatientReport(
        reports.page,
        info,
        sample.labNumber,
        "validated",
      );
      await evidence(reports.page, info, "report-page-after-generate");
      expect(pdf.filename).toBe("ReportPrint.pdf");
      expect(pdf.text).toContain(sample.labNumber);
      expect(pdf.text).toMatch(/Hemoglobin/i);
      expect(pdf.text).toMatch(/14\.7/);
      expect(pdf.text.toUpperCase()).toContain(
        sample.patient.lastName.toUpperCase(),
      );
      expect(
        pdf.text,
        "a validated sample is not a partial report",
      ).not.toMatch(/partial report/i);
      expect(pdf.text).not.toMatch(/Awaiting validation/i);
      expect(pdf.text).toMatch(/Results: final report/i);
      expect(pdf.text).toMatch(/RELEASED BY System Test Validation/i);
    } finally {
      await reports.context.close();
    }
  });

  test("TC_S06_02 mã mẫu không tồn tại không tạo báo cáo kết quả", async ({
    browser,
  }, info) => {
    const reception = await rolePage(browser, "reception");
    let missingNumber = "";
    try {
      // A real formatted number that is reserved but never saved as an order.
      missingNumber = await generatedNumber(reception.page);
      await expectOrderAbsent(reception.page, missingNumber);
      await recordFixture(info, { missingNumber });
    } finally {
      await reception.context.close();
    }
    const reports = await rolePage(browser, "reports");
    try {
      const pdf = await generatePatientReport(
        reports.page,
        info,
        missingNumber,
        "missing",
      );
      expect(pdf.text).toMatch(/No reports met printing criteria/i);
      expect(pdf.text).not.toContain(missingNumber);
      expect(pdf.text).not.toMatch(/Hemoglobin/i);
      expect(pdf.bytes).toBeLessThan(10_000);
      await evidence(reports.page, info, "report-for-missing-order");
    } finally {
      await reports.context.close();
    }
  });

  test("TC_S06_03 mẫu chưa duyệt không để lộ kết quả trong báo cáo", async ({
    browser,
  }, info) => {
    const sample = await prepareAwaitingValidation(browser, info, NORMAL_VALUE);
    const reports = await rolePage(browser, "reports");
    try {
      const pdf = await generatePatientReport(
        reports.page,
        info,
        sample.labNumber,
        "unvalidated",
      );
      expect(pdf.text).toContain(sample.labNumber);
      expect(pdf.text).toMatch(/partial report/i);
      expect(pdf.text).toMatch(/Awaiting validation/i);
      expect(pdf.text, "an unvalidated value must not be printed").not.toMatch(
        /14\.7/,
      );
      expect(pdf.text).toMatch(/Not yet complete/i);
      expect(pdf.text, "nobody has released an unvalidated result").not.toMatch(
        /RELEASED BY System Test Validation/i,
      );
      await evidence(reports.page, info, "report-for-unvalidated");
    } finally {
      await reports.context.close();
    }
  });

  test("TC_S06_04 User Account Administrator bị chặn ở Reports → Routine", async ({
    browser,
  }, info) => {
    const sample = await prepareAwaitingValidation(browser, info, NORMAL_VALUE);
    const reports = await rolePage(browser, "reports");
    const users = await rolePage(browser, "users");
    try {
      const control = await generatePatientReport(
        reports.page,
        info,
        sample.labNumber,
        "control",
      );
      expect(control.text).toContain(sample.labNumber);

      const nav = users.page.getByRole("navigation", {
        name: "Side navigation",
      });
      await nav.getByRole("button", { name: "Reports", exact: true }).click();
      await nav.getByRole("link", { name: "Routine", exact: true }).click();
      await expect(
        users.page.getByRole("heading", { name: "Access Denied", exact: true }),
      ).toBeVisible();
      await evidence(users.page, info, "restricted-ui");
      await expect(
        users.page.getByRole("button", { name: "Generate Printable Version" }),
      ).toHaveCount(0);
      await expect(users.page.getByText(sample.labNumber)).toHaveCount(0);
    } finally {
      await users.context.close();
      await reports.context.close();
    }
  });
});
