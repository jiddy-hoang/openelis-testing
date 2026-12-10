import { test, expect } from "@playwright/test";
import { account } from "../support/accounts";
import { evidence, loginAs, logout, API } from "../support/ui";

const roles = [
  "admin",
  "users",
  "reception",
  "results",
  "reports",
  "validation",
  "audit",
  "import",
  "pathology",
  "cytology",
  "qa",
];
test.describe("S00 phiên và quyền thực tế @uyen", () => {
  for (const role of roles) {
    test(`TC_S00_01 ${role}: đăng nhập đúng Role`, async ({ page }, info) => {
      const session = await loginAs(page, role);
      expect(session.loginName).toBe(account(role).username);
      await evidence(page, info, "authenticated-" + role);
    });
  }
  test("TC_S00_02 sai mật khẩu không tạo phiên", async ({ page }, info) => {
    await page.goto("/login");
    await page.locator("#loginName").fill(account("no_business").username);
    await page.locator("#password").fill("Incorrect!9Aa");
    await page.locator('[data-cy="loginButton"]').click();
    await expect(page.locator("#loginName")).toBeVisible();
    await expect(
      page.getByText(/invalid|incorrect|failed|not valid/i),
    ).toBeVisible();
    const session = await (await page.request.get(API + "/session")).json();
    expect(session.authenticated).toBe(false);
    await evidence(page, info, "invalid-login");
  });
  test("TC_S00_03 đăng xuất làm mất phiên", async ({ page }, info) => {
    await loginAs(page, "reception");
    await logout(page);
    await page.goto("/order/clinical/enter");
    await expect(page.locator("#loginName")).toBeVisible();
    expect(
      (await (await page.request.get(API + "/session")).json()).authenticated,
    ).toBe(false);
    await evidence(page, info, "logout-protected-route");
  });
});
