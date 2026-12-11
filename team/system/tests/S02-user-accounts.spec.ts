import { test, expect, type Browser, type Page } from "@playwright/test";
import { API, csrf, evidence, loginAs, rolePage } from "../support/ui";
import { recordFixture } from "../support/orders";
import {
  ACCOUNT_API,
  ADD_SUCCESS,
  ADD_USER,
  SERVER_ERROR,
  UPDATE_SUCCESS,
  USER_LIST,
  blankForm,
  countByName,
  editUser,
  fillAndSaveAddUser,
  findCombinedId,
  newAccount,
  payloadFor,
  readAccount,
  saveAccountApi,
  tryLogin,
  updateAccountApi,
  wasSaved,
  type Account,
} from "../support/users";

// US02 is owned by Role "users" (User Account Administrator). The application's own
// help text on the Add User page says this Role "has access to all the user account
// administration features", so the whole flow is expected to be open to it.
const ADMIN_ROLE = "users";

type Info = Parameters<typeof evidence>[1];

/**
 * Open an account-admin page through the real UI. A refused page is a finding, not a
 * reason to switch to the admin account: the soft assertion records the failure and the
 * case then continues with the same session's backend so the business rules (roles,
 * duplicates, disabled sign-in) are still checked and reported.
 */
async function openAdminPage(
  page: Page,
  url: string,
  info: Info,
  shot: string,
) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  const form = page.locator("#login-name");
  const denied = page.getByText("Access Denied", { exact: true });
  await expect(form.or(denied)).toBeVisible();
  const open = await form.isVisible();
  await evidence(page, info, shot);
  expect
    .soft(
      open,
      `User Account Administrator must be able to open ${url}; the page answered "Access Denied"`,
    )
    .toBe(true);
  return open;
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
  const combinedId = await findCombinedId(page, acct);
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
    await loginAs(page, ADMIN_ROLE);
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

    const uiOpen = await openAdminPage(page, ADD_USER, info, "add-user-page");
    if (uiOpen) {
      await fillAndSaveAddUser(page, acct);
      await expectNotice(page, ADD_SUCCESS);
      await evidence(page, info, "add-user-saved");
    } else {
      const saved = await saveAccountApi(page, acct);
      await info.attach("backend-save-after-ui-denied.json", {
        body: JSON.stringify({ status: saved.status, saved: wasSaved(saved) }),
        contentType: "application/json",
      });
      expect(wasSaved(saved), saved.body.slice(0, 200)).toBe(true);
    }

    // Find it again: the saved account is readable with exactly the chosen scope.
    const combinedId = await findCombinedId(page, acct);
    expect(combinedId, "created account must be found again").not.toBeNull();
    const stored = await readAccount(page, combinedId as string);
    expect(stored.userLoginName).toBe(acct.loginName);
    expect(stored.accountDisabled).toBe("N");
    expect(stored.accountActive).toBe("Y");
    expect(stored.selectedRoles).toEqual([]);
    expect(stored.selectedTestSectionLabUnits).toEqual({
      [hematology!.id]: [resultsRole!.roleId],
    });

    if (uiOpen) {
      await page.goto(USER_LIST, { waitUntil: "domcontentloaded" });
      await page.locator("#user-name-search-bar").fill(acct.lastName);
      await page.locator("#user-name-search-bar").press("Enter");
      await expect(
        page.getByRole("row").filter({ hasText: acct.loginName }),
      ).toBeVisible();
      await evidence(page, info, "account-found-in-list");
    }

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
    await loginAs(page, ADMIN_ROLE);
    const { acct, combinedId } = await prepareOwnedAccount(page, info);

    // Control: before the change the same credentials do open a session.
    const before = await sessionOf(browser, acct);
    expect(before.outcome).toBe("signed-in");
    expect(before.session.authenticated).toBe(true);

    // "Tắt hoạt động" = Account Disabled = Y: the only account flag the sign-in check
    // reads (CustomUserDetailsService); "Is Active" is not consulted at login.
    const uiOpen = await openAdminPage(
      page,
      editUser(combinedId),
      info,
      "edit-user-page",
    );
    if (uiOpen) {
      await page.locator('label[for="radio-3"]').click();
      await page.locator('[data-cy="saveButton"]').click();
      await expectNotice(page, UPDATE_SUCCESS);
      await evidence(page, info, "account-disabled-saved");
    } else {
      const saved = await updateAccountApi(page, combinedId, {
        accountDisabled: "Y",
      });
      await info.attach("backend-disable-after-ui-denied.json", {
        body: JSON.stringify({ status: saved.status, saved: wasSaved(saved) }),
        contentType: "application/json",
      });
      expect(wasSaved(saved), saved.body.slice(0, 200)).toBe(true);
    }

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
    await loginAs(page, ADMIN_ROLE);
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

    const uiOpen = await openAdminPage(
      page,
      ADD_USER,
      info,
      "add-user-page-duplicate",
    );
    if (uiOpen) {
      await fillAndSaveAddUser(page, clash);
      await expectNotice(page, SERVER_ERROR);
      await expect(
        page
          .locator(".cds--actionable-notification, .cds--toast-notification")
          .filter({ hasText: ADD_SUCCESS }),
      ).toHaveCount(0);
      await evidence(page, info, "duplicate-login-refused");
    } else {
      const refused = await saveAccountApi(page, clash);
      await info.attach("backend-duplicate-after-ui-denied.json", {
        body: JSON.stringify({
          status: refused.status,
          saved: wasSaved(refused),
        }),
        contentType: "application/json",
      });
      expect(wasSaved(refused), "duplicate loginName must not be saved").toBe(
        false,
      );
    }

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
  });

  test("TC_S02_04 Results không được quản lý tài khoản hay cấp Role", async ({
    browser,
  }, info) => {
    const admin = await rolePage(browser, ADMIN_ROLE);
    const results = await rolePage(browser, "results");
    try {
      // Independent control account owned by this case.
      const { acct, combinedId } = await prepareOwnedAccount(admin.page, info);
      const storedBefore = await readAccount(admin.page, combinedId);
      const usersBefore = await userCount(admin.page);
      const meta = await blankForm(admin.page);

      await results.page.goto(ADD_USER, { waitUntil: "domcontentloaded" });
      await expect(
        results.page.getByText("Access Denied", { exact: true }),
      ).toBeVisible();
      await expect(results.page.locator("#login-name")).toHaveCount(0);
      await evidence(results.page, info, "results-add-user-denied");

      // Valid requests (payloads built from a permitted Role's form) under the Results session.
      const intruder = newAccount({ Hematology: ["Reports"] });
      const create = await results.page.request.post(ACCOUNT_API, {
        headers: { "X-CSRF-Token": await csrf(results.page) },
        data: payloadFor(meta, intruder),
      });
      const reportsRole = meta.labUnitRoles.find(
        (r) => r.roleName === "Reports",
      )!;
      const hematology = meta.testSections.find(
        (s) => s.value === "Hematology",
      )!;
      const grant = await results.page.request.post(ACCOUNT_API, {
        headers: { "X-CSRF-Token": await csrf(results.page) },
        data: {
          ...storedBefore,
          globalRoles: undefined,
          labUnitRoles: undefined,
          testSections: undefined,
          systemUsers: undefined,
          selectedTestSectionLabUnits: {
            [hematology.id]: [
              ...(storedBefore.selectedTestSectionLabUnits[hematology.id] ??
                []),
              reportsRole.roleId,
            ],
          },
        },
      });
      await info.attach("authorization-check.json", {
        body: JSON.stringify(
          {
            createStatus: create.status(),
            grantStatus: grant.status(),
            intruderLoginName: intruder.loginName,
            controlLoginName: acct.loginName,
          },
          null,
          2,
        ),
        contentType: "application/json",
      });
      expect([401, 403], "create must be refused").toContain(create.status());
      expect([401, 403], "role grant must be refused").toContain(
        grant.status(),
      );

      // Nothing changed.
      expect(await countByName(admin.page, intruder)).toBe(0);
      expect(await userCount(admin.page)).toBe(usersBefore);
      const storedAfter = await readAccount(admin.page, combinedId);
      expect(storedAfter.selectedTestSectionLabUnits).toEqual(
        storedBefore.selectedTestSectionLabUnits,
      );
      const signIn = await sessionOf(browser, acct);
      expect([...signIn.session.roles].sort()).toEqual(["Results"]);
    } finally {
      await results.context.close();
      await admin.context.close();
    }
  });
});
