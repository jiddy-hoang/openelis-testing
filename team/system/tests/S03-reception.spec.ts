import { test, expect } from "@playwright/test";
import { csrf, evidence, loginAs, rolePage } from "../support/ui";
import {
  ENTER_ORDER,
  SAVE_ORDER,
  createOrderThroughUI,
  expectOrderAbsent,
  generatedNumber,
  openNewOrder,
  recordFixture,
  selectHematologyTest,
} from "../support/orders";

test.describe("US03 Reception tiếp nhận mẫu @thuy", () => {
  test("TC_S03_01 tạo mẫu và mở lại đúng bệnh nhân, xét nghiệm", async ({
    page,
  }, info) => {
    await loginAs(page, "reception");
    const order = await createOrderThroughUI(page, info);
    await page.goto(
      `${ENTER_ORDER}?order=${encodeURIComponent(order.labNumber)}`,
      { waitUntil: "domcontentloaded" },
    );
    await expect(page.locator("#labNumber")).toHaveValue(order.labNumber);
    const section = page.getByTestId("patient-search-section");
    await expect(section.locator(".selected-entity-card")).toContainText(
      order.patient.nationalId,
    );
    await section
      .getByRole("button", { name: "Edit details", exact: true })
      .click();
    await expect(section.locator("#nationalId")).toHaveValue(
      order.patient.nationalId,
    );
    await expect(section.locator("#nationalId")).toBeDisabled();
    await expect(
      page.getByTestId("order-sample-test-section").locator("#test-0-15"),
    ).toBeChecked();
    await evidence(page, info, "persisted-order-reopened");
  });

  test("TC_S03_02 thiếu bệnh nhân bắt buộc không lưu mẫu", async ({
    page,
  }, info) => {
    await loginAs(page, "reception");
    const labNumber = await openNewOrder(page);
    await recordFixture(info, {
      labNumber,
      expected: "no saved order; missing patient",
    });
    await selectHematologyTest(page);
    await expect(
      page.getByText("Select or create the patient", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Save and exit", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: /^Save and next/ }),
    ).toBeDisabled();
    await expectOrderAbsent(page, labNumber);
    await evidence(page, info, "missing-required-patient");
  });

  test("TC_S03_03 tìm mã hợp lệ nhưng chưa tồn tại báo không tìm thấy", async ({
    page,
  }, info) => {
    await loginAs(page, "reception");
    await openNewOrder(page);
    // Reserve a real formatted identifier, but never save an order for it.
    const missingNumber = await generatedNumber(page);
    await expectOrderAbsent(page, missingNumber);
    await recordFixture(info, { missingNumber });
    const response = page.waitForResponse(
      (r) =>
        r.url().includes("/rest/order/search?") &&
        new URL(r.url()).searchParams.get("labNumber") === missingNumber,
    );
    await page.locator("#order-barcode-search").fill(missingNumber);
    await page.locator("#order-barcode-search").press("Enter");
    await response;
    await expect(page.locator(".barcode-feedback")).toContainText(
      "Order not found",
    );
    await expect(
      page
        .getByTestId("patient-search-section")
        .locator(".selected-entity-card"),
    ).toHaveCount(0);
    await expectOrderAbsent(page, missingNumber);
    await evidence(page, info, "unknown-order");
  });

  test("TC_S03_04 Reports không được mở và ghi chức năng tiếp nhận mẫu", async ({
    browser,
  }, info) => {
    const reception = await rolePage(browser, "reception");
    const reports = await rolePage(browser, "reports");
    try {
      // Independent control: prove the payload is accepted under Reception first.
      const control = await createOrderThroughUI(reception.page, info);
      const labNumber = await generatedNumber(reception.page);
      const payload = structuredClone(control.payload);
      payload.patientUpdateStatus = "NO_ACTION";
      payload.patientProperties.patientUpdateStatus = "NO_ACTION";
      payload.patientProperties.patientPK = control.patientId;
      payload.sampleOrderItems.labNo = labNumber;
      payload.sampleOrderItems.sampleId = "";
      await recordFixture(info, {
        controlLabNumber: control.labNumber,
        attemptedLabNumber: labNumber,
        patientId: control.patientId,
      });
      await expectOrderAbsent(reception.page, labNumber);
      await reports.page.goto(ENTER_ORDER, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      await expect(
        reports.page.getByText("Access Denied", { exact: true }),
      ).toBeVisible();
      await expect(
        reports.page.getByRole("button", { name: "OK", exact: true }),
      ).toBeVisible();
      await expect(reports.page.locator("#labNumber")).toHaveCount(0);
      // Overlay react-confirm-alert fade-in từ opacity 0; toBeVisible không xét
      // opacity. Chụp khung nhìn với animation tắt để ảnh có hộp thoại từ chối.
      const deniedShot = info.outputPath("reports-intake-denied.png");
      await reports.page.screenshot({
        path: deniedShot,
        animations: "disabled",
      });
      await info.attach("reports-intake-denied", {
        path: deniedShot,
        contentType: "image/png",
      });
      const response = await reports.page.request.post(SAVE_ORDER, {
        headers: { "X-CSRF-Token": await csrf(reports.page) },
        data: payload,
      });
      const status = response.status();
      await info.attach("authorization-check.json", {
        body: JSON.stringify(
          { status, attemptedLabNumber: labNumber },
          null,
          2,
        ),
        contentType: "application/json",
      });
      await expectOrderAbsent(reception.page, labNumber);
      expect(
        [401, 403],
        "Valid write must be refused by authorization",
      ).toContain(status);
    } finally {
      await reports.context.close();
      await reception.context.close();
    }
  });
});
