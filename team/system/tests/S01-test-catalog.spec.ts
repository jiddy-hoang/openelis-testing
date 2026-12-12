import { test, expect, type Page } from "@playwright/test";
import { API, csrf, evidence, loginAs, rolePage } from "../support/ui";
import { recordFixture } from "../support/orders";

// US01 — Global Administrator thêm và sửa một mục danh mục thử.
// Mục danh mục được chọn: Panel trong Test Catalog (Admin → Test Catalog → Panels).
// Panel mới tạo luôn ở trạng thái không hoạt động (chưa có test thành viên), nên
// không xuất hiện ở màn hình nghiệp vụ và không ảnh hưởng danh mục dùng chung.
// Mọi panel do ca tạo có tên ST-<run>-xx; không sửa panel có sẵn hay tài khoản admin.

const PANELS = API + "/rest/test-catalog/panels";
const LIST = "/MasterListsPage/TestCatalogList?entity=panels";
const editorPath = (id: string) =>
  `/MasterListsPage/TestCatalogEditor/panel/${id}/basic-info`;

/** 8 ký tự in hoa: tên ST-<run>-01 dài 14, dưới giới hạn 20 của panel. */
function runId() {
  return (
    Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5)
  ).toUpperCase();
}

/** Fixture qua API thật, bằng phiên admin. 201 chứng minh panel mới do ca sở hữu. */
async function createOwnedPanel(page: Page, name: string) {
  const response = await page.request.post(PANELS, {
    headers: { "X-CSRF-Token": await csrf(page) },
    data: { name, active: false },
  });
  expect(
    response.status(),
    `Fixture ${name} must be newly created (201), not an existing panel`,
  ).toBe(201);
  const id = String((await response.json()).id);
  expect(id).not.toBe("");
  return id;
}

async function readPanel(page: Page, id: string) {
  const response = await page.request.get(`${PANELS}/${id}`);
  expect(response.status(), `Read back panel ${id}`).toBe(200);
  return response.json();
}

/** Panel trùng tên theo đúng quy tắc ứng dụng: bỏ khoảng trắng, không phân biệt hoa thường. */
async function panelsNamed(page: Page, name: string) {
  const response = await page.request.get(PANELS, {
    params: { includeInactive: "true" },
  });
  expect(response.status()).toBe(200);
  const wanted = name.trim().toLowerCase();
  return (await response.json()).filter(
    (p: { name?: string }) => (p.name || "").trim().toLowerCase() === wanted,
  );
}

function snapshot(panel: Record<string, unknown>) {
  return {
    id: String(panel.id),
    name: panel.name,
    description: panel.description,
    active: panel.active,
    domain: panel.domain,
    testCount: panel.testCount,
  };
}

const saveButton = (page: Page) =>
  page.getByRole("button", { name: "Save", exact: true });

const isBasicInfoPut = (url: string, method: string) =>
  method === "PUT" &&
  /\/rest\/test-catalog\/panels\/\d+\/basic-info$/.test(url);

test.describe("US01 Global Administrator quản trị mục danh mục thử @thuy", () => {
  test("TC_S01_01 thêm và sửa panel hợp lệ, dữ liệu giữ sau tải lại, đối chứng không đổi", async ({
    page,
  }, info) => {
    await loginAs(page, "admin");
    const run = runId();
    const name = `ST-${run}-01`;
    const controlName = `ST-${run}-CT`;
    const firstDescription = `ST ${run} mo ta ban dau`;
    const editedDescription = `ST ${run} mo ta da sua`;

    const controlId = await createOwnedPanel(page, controlName);
    const controlBefore = snapshot(await readPanel(page, controlId));
    await recordFixture(info, {
      run,
      controlId,
      controlName,
      plannedName: name,
      stage: "before-ui-create",
    });

    // Thêm qua UI thật: danh sách Panels → Add Panel → nhập → Save.
    await page.goto(LIST, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.getByTestId("panel-add").click();
    await expect(page).toHaveURL(
      /\/TestCatalogEditor\/panel\/new\/basic-info$/,
    );
    await page.locator("#panel-name").fill(name);
    await page.locator("#panel-description").fill(firstDescription);
    const created = page.waitForResponse(
      (r) => r.url().endsWith(PANELS) && r.request().method() === "POST",
    );
    const firstSave = page.waitForResponse((r) =>
      isBasicInfoPut(r.url(), r.request().method()),
    );
    await saveButton(page).click();
    const createdResponse = await created;
    expect(createdResponse.status(), "UI create must mint a new panel").toBe(
      201,
    );
    const panelId = String((await createdResponse.json()).id);
    expect((await firstSave).status()).toBe(200);
    await recordFixture(info, {
      run,
      panelId,
      name,
      controlId,
      controlName,
      stage: "created",
    });
    await expect(page).toHaveURL(new RegExp(`/panel/${panelId}/basic-info$`));

    // Tìm lại đúng mục trong danh sách (tải trang mới), mở editor từ kết quả tìm.
    await page.goto(`${LIST}&search=${encodeURIComponent(name)}`, {
      waitUntil: "domcontentloaded",
    });
    const rows = page.getByTestId("panels-table").locator("tbody tr");
    await expect(rows.filter({ hasText: name })).toHaveCount(1);
    await expect(rows).toHaveCount(1);
    await evidence(page, info, "panel-found-in-list");
    await rows.getByRole("button", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/panel/${panelId}/basic-info$`));
    await expect(page.locator("#panel-name")).toHaveValue(name);
    await expect(page.locator("#panel-description")).toHaveValue(
      firstDescription,
    );

    // Sửa mô tả qua UI, lưu, tải lại.
    await page.locator("#panel-description").fill(editedDescription);
    const editSave = page.waitForResponse((r) =>
      isBasicInfoPut(r.url(), r.request().method()),
    );
    await saveButton(page).click();
    expect((await editSave).status()).toBe(200);
    await expect(
      page.getByText("Successfully Added/Edited").first(),
    ).toBeVisible();
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("#panel-name")).toHaveValue(name);
    await expect(page.locator("#panel-description")).toHaveValue(
      editedDescription,
    );
    await evidence(page, info, "panel-edited-after-reload");

    // Đọc lại backend: đúng tên/mô tả, vẫn không hoạt động, chỉ một panel tên này.
    const after = snapshot(await readPanel(page, panelId));
    expect(after.name).toBe(name);
    expect(after.description).toBe(editedDescription);
    expect(after.active).toBe(false);
    expect(await panelsNamed(page, name)).toHaveLength(1);
    // Đối chứng không đổi.
    expect(snapshot(await readPanel(page, controlId))).toEqual(controlBefore);
    await recordFixture(info, {
      run,
      panelId,
      after,
      controlId,
      control: controlBefore,
      stage: "verified",
    });
  });

  test("TC_S01_02 thiếu tên bắt buộc thì báo lỗi và không tạo panel", async ({
    page,
  }, info) => {
    await loginAs(page, "admin");
    const run = runId();
    const description = `ST ${run} khong ten`;
    await recordFixture(info, {
      run,
      description,
      expected: "no panel created; name required",
    });

    const writes: string[] = [];
    page.on("request", (r) => {
      if (
        r.method() !== "GET" &&
        r.url().includes("/rest/test-catalog/panels")
      ) {
        writes.push(`${r.method()} ${r.url()}`);
      }
    });

    await page.goto(LIST, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.getByTestId("panel-add").click();
    await expect(page).toHaveURL(
      /\/TestCatalogEditor\/panel\/new\/basic-info$/,
    );
    await expect(page.locator("#panel-name")).toHaveValue("");
    await page.locator("#panel-description").fill(description);
    await saveButton(page).click();

    await expect(page.getByText("A panel name is required.")).toBeVisible();
    await expect(page).toHaveURL(
      /\/TestCatalogEditor\/panel\/new\/basic-info$/,
    );
    await evidence(page, info, "missing-panel-name");
    expect(writes, "UI must not send any write without a name").toEqual([]);

    // Backend cũng từ chối tên rỗng (lớp dữ liệu không hợp lệ), không chỉ UI chặn.
    const blank = await page.request.post(PANELS, {
      headers: { "X-CSRF-Token": await csrf(page) },
      data: { name: "   ", active: false },
    });
    await info.attach("blank-name-check.json", {
      body: JSON.stringify({ status: blank.status() }, null, 2),
      contentType: "application/json",
    });
    expect(blank.status()).toBe(422);

    const response = await page.request.get(PANELS, {
      params: { includeInactive: "true" },
    });
    expect(response.status()).toBe(200);
    const panels: { name?: string; description?: string }[] =
      await response.json();
    expect(panels.filter((p) => !(p.name || "").trim())).toHaveLength(0);
    expect(panels.filter((p) => p.description === description)).toHaveLength(0);
  });

  test("TC_S01_03 Reception không đọc, sửa hay thêm được danh mục quản trị", async ({
    browser,
  }, info) => {
    const admin = await rolePage(browser, "admin");
    const reception = await rolePage(browser, "reception");
    try {
      const run = runId();
      const controlName = `ST-${run}-CT`;
      const attemptedName = `ST-${run}-03`;
      const controlId = await createOwnedPanel(admin.page, controlName);
      const controlBefore = snapshot(await readPanel(admin.page, controlId));
      await recordFixture(info, { run, controlId, controlName, attemptedName });

      // Mở thẳng URL quản trị bằng Reception.
      await reception.page.goto(editorPath(controlId), {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      const denied = reception.page.getByText("Access Denied", { exact: true });
      await expect(denied).toBeVisible();
      await expect(
        reception.page.getByRole("button", { name: "OK", exact: true }),
      ).toBeVisible();
      // Overlay react-confirm-alert có hiệu ứng fade-in từ opacity 0; toBeVisible
      // không xét opacity. Tắt animation khi chụp để ảnh ở trạng thái cuối.
      const deniedShot = info.outputPath("reception-admin-url-denied.png");
      await reception.page.screenshot({
        path: deniedShot,
        animations: "disabled",
      });
      await info.attach("reception-admin-url-denied", {
        path: deniedShot,
        contentType: "image/png",
      });
      await expect(reception.page.locator("#panel-name")).toHaveCount(0);
      await expect(reception.page.getByText(controlName)).toHaveCount(0);
      // Quan sát (không dùng để kết luận): menu quản trị bên trái có hiện không.
      const adminMenuVisible = await reception.page
        .getByText("Panel Editor", { exact: true })
        .isVisible();
      await info.attach("ui-observation.json", {
        body: JSON.stringify(
          { deniedDialogVisible: await denied.isVisible(), adminMenuVisible },
          null,
          2,
        ),
        contentType: "application/json",
      });

      // Gọi thẳng backend bằng phiên hợp lệ + CSRF của Reception.
      const token = await csrf(reception.page);
      const read = await reception.page.request.get(`${PANELS}/${controlId}`, {
        maxRedirects: 0,
      });
      const readBody = await read.text();
      const edit = await reception.page.request.put(
        `${PANELS}/${controlId}/basic-info`,
        {
          headers: { "X-CSRF-Token": token },
          data: { description: `ST ${run} bi chan` },
          maxRedirects: 0,
        },
      );
      const create = await reception.page.request.post(PANELS, {
        headers: { "X-CSRF-Token": token },
        data: { name: attemptedName, active: false },
        maxRedirects: 0,
      });
      await info.attach("authorization-check.json", {
        body: JSON.stringify(
          {
            controlId,
            read: read.status(),
            edit: edit.status(),
            create: create.status(),
            attemptedName,
          },
          null,
          2,
        ),
        contentType: "application/json",
      });

      // Hậu điều kiện đọc bằng admin trước khi kết luận mã trạng thái.
      expect(snapshot(await readPanel(admin.page, controlId))).toEqual(
        controlBefore,
      );
      expect(await panelsNamed(admin.page, attemptedName)).toHaveLength(0);
      expect(readBody, "No admin catalog data may leak").not.toContain(
        controlName,
      );
      expect([401, 403], "Admin read must be refused").toContain(read.status());
      expect([401, 403], "Admin edit must be refused").toContain(edit.status());
      expect([401, 403], "Admin create must be refused").toContain(
        create.status(),
      );
    } finally {
      await reception.context.close();
      await admin.context.close();
    }
  });
});
