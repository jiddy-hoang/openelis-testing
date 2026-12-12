import { test, expect, type Browser, type Page } from "@playwright/test";
import { API, evidence, loginAs } from "../support/ui";
import { recordFixture } from "../support/orders";
import {
  ADD_SUCCESS,
  UPDATE_SUCCESS,
  blankForm,
  countByName,
  fillAndSaveAddUser,
  newAccount,
  readAccount,
  saveAccountApi,
  tryLogin,
  wasSaved,
  type Account,
} from "../support/users";

type Info = Parameters<typeof evidence>[1];
const menu = (page: Page) =>
  page.getByRole("navigation", { name: "Side navigation" });
const link = (page: Page, name: string) =>
  menu(page).getByRole("link", { name, exact: true });
const search = (page: Page) => page.locator("#user-name-search-bar");

async function management(page: Page) {
  if (!(await link(page, "User Management").isVisible()))
    await link(page, "Admin").click({ timeout: 6000 });
  await link(page, "User Management").click({ timeout: 6000 });
}

async function admin(page: Page) {
  const { ST_ADMIN_USER: user, ST_ADMIN_PASSWORD: password } = process.env;
  if (!user || !password)
    throw Error("Set local ST_ADMIN_USER and ST_ADMIN_PASSWORD");
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.fill("#loginName", user);
  await page.fill("#password", password);
  if (
    (await page.inputValue("#loginName")) !== user ||
    (await page.inputValue("#password")) !== password
  )
    throw Error("Local admin form not ready");
  await page.click('[data-cy="loginButton"]');
  await expect(menu(page)).toBeVisible();
  const session = await (await page.request.get(API + "/session")).json();
  expect(session.loginName).toBe(user);
  expect(session.roles).toContain("Global Administrator");
  await management(page);
  await expect(search(page)).toBeVisible();
}

async function add(page: Page) {
  await page
    .getByRole("button", { name: "Add", exact: true })
    .click({ timeout: 6000 });
  await expect(page.locator("#login-name")).toBeVisible();
}

async function locateAccount(page: Page, acct: Account, info: Info) {
  if (!(await search(page).isVisible())) await management(page);
  await search(page).fill(acct.lastName);
  await search(page).press("Enter");
  const row = page.getByRole("row").filter({ hasText: acct.loginName });
  await expect(row).toBeVisible({ timeout: 8000 });
  await evidence(page, info, "account-found-in-list");
  await row.locator("label").first().click({ timeout: 5000 });
  await page.locator('[data-cy="modify-button"]').click({ timeout: 5000 });
  await expect(page.locator("#login-name")).toHaveValue(acct.loginName, {
    timeout: 8000,
  });
  const id = new URL(page.url()).searchParams.get("ID");
  expect(id).toMatch(/^\d+-\d+$/);
  return id!;
}
async function expectNotice(page: Page, text: string) {
  await expect(
    page
      .locator(".cds--actionable-notification, .cds--toast-notification")
      .filter({ hasText: text }),
  ).toBeVisible();
}

async function prepareOwnedAccount(page: Page, info: Info) {
  // Precondition only ("tài khoản riêng vừa chuẩn bị"): the tested action never uses it.
  const acct = newAccount();
  const saved = await saveAccountApi(page, acct);
  expect(wasSaved(saved), saved.body.slice(0, 200)).toBe(true);
  const combinedId = await locateAccount(page, acct, info);
  expect(combinedId, "prepared account must be readable").not.toBeNull();
  await recordFixture(info, {
    loginName: acct.loginName,
    firstName: acct.firstName,
    lastName: acct.lastName,
    labRoles: acct.labRoles,
    combinedId,
  });
  return { acct, combinedId: combinedId as string };
}

async function sessionOf(browser: Browser, acct: Account) {
  const attempt = await tryLogin(browser, acct.loginName, acct.password);
  const result = { outcome: attempt.outcome, session: attempt.session };
  await attempt.context.close();
  return result;
}

async function userCount(page: Page) {
  return (await (await page.request.get(API + "/rest/users")).json()).length;
}

test.describe("US02 quản lý tài khoản thử @uyen", () => {
  test("TC_S02_01 tạo tài khoản có Results ở Hematology rồi tìm lại", async ({
    page,
    browser,
  }, info) => {
    await admin(page);
    const acct = newAccount({ Hematology: ["Results"] });
    await recordFixture(info, {
      loginName: acct.loginName,
      firstName: acct.firstName,
      lastName: acct.lastName,
      labRoles: acct.labRoles,
    });
    const meta = await blankForm(page);
    const resultsRole = meta.labUnitRoles.find((r) => r.roleName === "Results");
    const hematology = meta.testSections.find((s) => s.value === "Hematology");
    expect(resultsRole && hematology).toBeTruthy();

    await add(page);
    await fillAndSaveAddUser(page, acct);
    await expectNotice(page, ADD_SUCCESS);
    await evidence(page, info, "add-user-saved");

    // Find it again: the saved account is readable with exactly the chosen scope.
    const combinedId = await locateAccount(page, acct, info);
    expect(combinedId, "created account must be found again").not.toBeNull();
    const stored = await readAccount(page, combinedId as string);
    expect(stored.userLoginName).toBe(acct.loginName);
    expect(stored.accountDisabled).toBe("N");
    expect(stored.accountActive).toBe("Y");
    expect(stored.selectedRoles).toEqual([]);
    expect(stored.selectedTestSectionLabUnits).toEqual({
      [hematology!.id]: [resultsRole!.roleId],
    });

    // The real session of the new account proves the effective Role and scope.
    const signIn = await sessionOf(browser, acct);
    expect(signIn.outcome).toBe("signed-in");
    expect(signIn.session.authenticated).toBe(true);
    expect(signIn.session.loginName).toBe(acct.loginName);
    expect([...signIn.session.roles].sort()).toEqual(["Results"]);
    expect(signIn.session.roles).not.toContain("Global Administrator");
    expect(signIn.session.userLabRolesMap).toEqual({ Hematology: ["Results"] });
  });

  test("TC_S02_02 tắt hoạt động tài khoản thì không đăng nhập mới được", async ({
    page,
    browser,
  }, info) => {
    await admin(page);
    const { acct, combinedId } = await prepareOwnedAccount(page, info);

    // Control: before the change the same credentials do open a session.
    const before = await sessionOf(browser, acct);
    expect(before.outcome).toBe("signed-in");
    expect(before.session.authenticated).toBe(true);

    // "Tắt hoạt động" = Account Disabled = Y: the only account flag the sign-in check
    // reads (CustomUserDetailsService); "Is Active" is not consulted at login.
    await page.locator('label[for="radio-3"]').click();
    await page.locator('[data-cy="saveButton"]').click();
    await expectNotice(page, UPDATE_SUCCESS);
    await evidence(page, info, "account-disabled-saved");

    const stored = await readAccount(page, combinedId);
    expect(stored.accountDisabled).toBe("Y");
    expect(stored.accountActive).toBe("Y");
    expect(stored.userLoginName).toBe(acct.loginName);

    const after = await tryLogin(browser, acct.loginName, acct.password);
    try {
      expect(after.outcome).not.toBe("signed-in");
      expect(after.session.authenticated).toBe(false);
      await evidence(after.page, info, "disabled-account-sign-in-refused");
    } finally {
      await after.context.close();
    }
  });

  test("TC_S02_03 tên đăng nhập trùng bị từ chối, tài khoản cũ giữ nguyên", async ({
    page,
    browser,
  }, info) => {
    await admin(page);
    const { acct, combinedId } = await prepareOwnedAccount(page, info);
    const storedBefore = await readAccount(page, combinedId);
    const usersBefore = await userCount(page);

    // A different person trying to reuse the same loginName, with a broader scope.
    const clash = newAccount({ Hematology: ["Reports"] });
    clash.loginName = acct.loginName;
    await recordFixture(info, {
      attemptedLoginName: clash.loginName,
      attemptedFirstName: clash.firstName,
      attemptedLastName: clash.lastName,
      attemptedLabRoles: clash.labRoles,
    });

    await management(page);
    await add(page);
    await fillAndSaveAddUser(page, clash);
    const notice = page
      .locator(
        ".cds--actionable-notification, .cds--toast-notification, .cds--form-requirement",
      )
      .filter({
        hasText: /duplicate|already|taken|exists|in use|server error/i,
      })
      .first();
    await expect(notice).toBeVisible();
    const feedback = await notice.innerText();
    await expect(
      page
        .locator(".cds--actionable-notification, .cds--toast-notification")
        .filter({ hasText: ADD_SUCCESS }),
    ).toHaveCount(0);
    await info.attach("duplicate-login-refused", {
      body: await page.screenshot({
        mask: [page.locator("input[type=password]")],
      }),
      contentType: "image/png",
    });

    // No second account, and the original keeps its roles and credentials.
    expect(await countByName(page, clash)).toBe(0);
    expect(await userCount(page)).toBe(usersBefore);
    const storedAfter = await readAccount(page, combinedId);
    expect(storedAfter.userLoginName).toBe(acct.loginName);
    expect(storedAfter.selectedTestSectionLabUnits).toEqual(
      storedBefore.selectedTestSectionLabUnits,
    );
    expect(storedAfter.selectedRoles).toEqual(storedBefore.selectedRoles);
    const signIn = await sessionOf(browser, acct);
    expect(signIn.outcome).toBe("signed-in");
    expect([...signIn.session.roles].sort()).toEqual(["Results"]);
    expect(signIn.session.userLabRolesMap).toEqual({ Hematology: ["Results"] });
    console.log(
      "US02_DUPLICATE: account count unchanged, original credentials and Results/Hematology preserved",
    );
    expect(feedback, "Explain that the login name already exists").toMatch(
      /duplicate|already (?:exists|in use|used|taken|registered)|(?:name|login|user).*?(?:exists|in use|taken)/i,
    );
  });

  test("TC_S02_04 Results không thấy chức năng quản lý tài khoản", async ({
    page,
  }, info) => {
    await loginAs(page, "results");
    await expect(
      menu(page).getByText("Results", { exact: true }).first(),
    ).toBeVisible();
    await expect(link(page, "Admin")).toBeHidden();
    await expect(link(page, "User Management")).toBeHidden();
    await evidence(page, info, "results-menu");
  });
  test("TC_S02_05 User Account Administrator mở được danh sách và biểu mẫu tạo tài khoản", async ({
    page,
  }, info) => {
    await loginAs(page, "users");
    await management(page);
    await expect(
      search(page)
        .or(page.getByText("Access Denied", { exact: true }))
        .first(),
    ).toBeVisible();
    await expect(
      search(page),
      "User Account Administrator should see the account list",
    )
      .toBeVisible({ timeout: 5000 })
      .catch(async (error) => {
        await evidence(page, info, "users-menu");
        if (await page.getByText("Access Denied", { exact: true }).isVisible())
          console.log("US02_USERS: Access Denied");
        throw error;
      });
    await add(page);
    await evidence(page, info, "users-add");
  });
});
