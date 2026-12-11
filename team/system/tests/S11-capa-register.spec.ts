import { test, expect, type Page } from "@playwright/test";
import { API, csrf, evidence, loginAs, rolePage, token } from "../support/ui";
import { recordFixture } from "../support/orders";
import { createCapa } from "../support/specialty";

const REGISTER = "/qa/qms/capa-register";
const EMPTY_TITLE = "No CAPAs match these filters";
// Due dates relative to the lab's "today": far future stays Open, past is Overdue.
const FUTURE = "2027-06-30";
const PAST = "2026-01-15";

async function openRegister(page: Page) {
  const loaded = page.waitForResponse((r) =>
    r.url().includes("/rest/nce/capa-register"),
  );
  await page.goto(REGISTER);
  return loaded;
}

async function pickStatus(page: Page, label: string) {
  await page.locator("#capa-status-filter").click();
  await page.getByRole("option", { name: label, exact: true }).click();
  await expect(
    page.locator("#capa-status-filter .cds--list-box__label"),
  ).toHaveText(label);
}

test.describe("US11 QA Officer tra cứu sổ CAPA @trung", () => {
  test("TC_S11_01 lọc đúng sự cố có hành động khắc phục, loại bản ghi đối chứng", async ({
    page,
    browser,
  }, info) => {
    const run = token();
    const target = await createCapa(browser, info, {
      assignee: `${run}-QA`,
      dueDate: FUTURE,
      action: `${run} target corrective action`,
    });
    const control = await createCapa(browser, info, {
      assignee: `${run}-OTHER`,
      dueDate: PAST,
      action: `${run} control corrective action`,
    });
    await loginAs(page, "qa");
    expect((await openRegister(page)).status()).toBe(200);
    await page.locator("#capa-assignee-filter").fill(`${run}-QA`);
    await pickStatus(page, "Open");
    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(target.nceNumber);
    await expect(rows.first()).toContainText(target.assignee);
    await expect(rows.first()).toContainText(target.dueDate);
    await expect(rows.first()).toContainText("Open");
    await expect(page.locator("tbody")).not.toContainText(control.nceNumber);
    await evidence(page, info, "capa-filtered-target");
    // The control record is in the register: the same run token reaches it as Overdue.
    await page.locator("#capa-assignee-filter").fill(run);
    await pickStatus(page, "Overdue");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(control.nceNumber);
    await expect(rows.first()).toContainText("Overdue");
    await expect(page.locator("tbody")).not.toContainText(target.nceNumber);
    await evidence(page, info, "capa-control-overdue");
  });

  test("TC_S11_02 lọc người phụ trách/trạng thái không có trong dữ liệu trả rỗng", async ({
    page,
    browser,
  }, info) => {
    const run = token();
    const seen = await createCapa(browser, info, {
      assignee: `${run}-QA`,
      dueDate: FUTURE,
      action: `${run} open corrective action`,
    });
    const absent = `${run}-ABSENT`;
    await recordFixture(info, {
      absentAssignee: absent,
      absentStatus: "Completed",
    });
    await loginAs(page, "qa");
    expect((await openRegister(page)).status()).toBe(200);
    // A real hit first, so stale rows on the empty filters would be detectable.
    await page.locator("#capa-assignee-filter").fill(seen.assignee);
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(page.locator("tbody")).toContainText(seen.nceNumber);
    await pickStatus(page, "Completed");
    await expect(page.getByText(EMPTY_TITLE)).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(0);
    await expect(page.locator("main, #root").first()).not.toContainText(
      seen.nceNumber,
    );
    await evidence(page, info, "capa-status-not-in-data");
    await pickStatus(page, "All");
    await page.locator("#capa-assignee-filter").fill(absent);
    await expect(page.getByText(EMPTY_TITLE)).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(0);
    await expect(page.locator("main, #root").first()).not.toContainText(
      seen.nceNumber,
    );
    await evidence(page, info, "capa-assignee-not-in-data");
  });

  test("TC_S11_03 User Account Administrator không đọc/sửa được dữ liệu CAPA", async ({
    page,
    browser,
  }, info) => {
    const run = token();
    const owned = await createCapa(browser, info, {
      assignee: `${run}-QA`,
      dueDate: FUTURE,
      action: `${run} protected corrective action`,
    });
    await loginAs(page, "users");
    await page.goto(REGISTER);
    await expect(
      page.getByRole("navigation", { name: "Side navigation" }),
    ).toBeVisible();
    const body = page.locator("main, #root").first();
    await expect(body).not.toContainText(owned.nceNumber);
    await expect(body).not.toContainText(owned.assignee);
    await evidence(page, info, "capa-register-denied-ui");

    const read = await page.request.get(API + "/rest/nce/capa-register");
    const readText = await read.text();
    const form = await page.request.get(API + "/rest/NCECorrectiveAction", {
      params: { nceNumber: owned.nceNumber },
    });
    const formText = await form.text();
    const write = await page.request.post(API + "/rest/NCECorrectiveAction", {
      headers: { "X-CSRF-Token": await csrf(page) },
      data: {
        id: owned.nceId,
        actionLog: [
          {
            correctiveAction: `${run} unauthorized edit`,
            actionType: "corrective",
            personResponsible: `${run}-INTRUDER`,
            dueDate: FUTURE,
          },
        ],
        dateCompleted: "",
        discussionDate: "",
      },
    });
    const writeText = await write.text();

    // Confirm with the QA officer that nothing changed.
    const qa = await rolePage(browser, "qa");
    let afterText = "";
    try {
      afterText = await (
        await qa.page.request.get(API + "/rest/nce/capa-register")
      ).text();
    } finally {
      await qa.context.close();
    }
    await info.attach("authorization-check.json", {
      body: JSON.stringify(
        {
          registerStatus: read.status(),
          correctiveActionReadStatus: form.status(),
          correctiveActionWriteStatus: write.status(),
          writeBody: writeText.slice(0, 200),
          intruderVisibleToQa: afterText.includes(`${run}-INTRUDER`),
          originalStillVisibleToQa: afterText.includes(owned.assignee),
        },
        null,
        2,
      ),
      contentType: "application/json",
    });
    expect([401, 403], "register API must refuse").toContain(read.status());
    expect(readText).not.toContain(owned.nceNumber);
    expect(formText, "corrective action form must not leak").not.toContain(
      owned.assignee,
    );
    expect(writeText).not.toContain('"success":true');
    expect(afterText, "unauthorized edit must not be stored").not.toContain(
      `${run}-INTRUDER`,
    );
    expect(afterText, "original action must remain").toContain(owned.assignee);
  });
});
