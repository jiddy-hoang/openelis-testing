// Helpers for US02 (account administration) @uyen.
// Everything here either prepares an owned test account or reads state back; the
// behaviour under test (create / disable / duplicate / denied) is driven from the
// spec through the real UI whenever the signed-in Role is allowed to open it.
import {
  expect,
  type Browser,
  type Page,
  type Response,
} from "@playwright/test";
import { accounts } from "./accounts";
import { API, csrf, fillLoginForm } from "./ui";

export const ADD_USER = "/MasterListsPage/userEdit?ID=0&startingRecNo=1";
export const editUser = (combinedId: string) =>
  `/MasterListsPage/userEdit?ID=${combinedId}&startingRecNo=1`;
export const USER_LIST = "/MasterListsPage/userManagement";
export const ACCOUNT_API = API + "/rest/UnifiedSystemUser";

// Login and person names only accept letters (and . _ @ - for login) in this
// deployment: userNameCharset has no digits, so run tags are letters too.
const letters = (n: number) =>
  Array.from({ length: n }, () =>
    String.fromCharCode(97 + Math.floor(Math.random() * 26)),
  ).join("");

export type Account = {
  loginName: string;
  password: string;
  firstName: string;
  lastName: string;
  /** Lab unit name -> lab unit role names, e.g. { Hematology: ["Results"] } */
  labRoles: Record<string, string[]>;
  globalRoles: string[];
};

export function newAccount(
  labRoles: Record<string, string[]> = { Hematology: ["Results"] },
): Account {
  const tag = letters(8);
  return {
    loginName: "stuyen" + tag,
    password: "Aa9!" + Math.random().toString(16).slice(2, 12),
    firstName: "Stuyen",
    lastName: "Case" + tag,
    labRoles,
    globalRoles: [],
  };
}

type RoleItem = { roleName: string; roleId: string };
type AccountForm = {
  globalRoles: RoleItem[];
  labUnitRoles: RoleItem[];
  testSections: { id: string; value: string }[];
  expirationDate: string;
  [key: string]: unknown;
};

/** Blank "Add User" form as the signed-in account is allowed to see it. */
export async function blankForm(page: Page): Promise<AccountForm> {
  const r = await page.request.get(ACCOUNT_API + "?ID=");
  expect(r.status()).toBe(200);
  return r.json();
}

export function payloadFor(form: AccountForm, a: Account) {
  const roleId = Object.fromEntries(
    [...form.globalRoles, ...form.labUnitRoles].map((r) => [
      r.roleName.trim(),
      r.roleId,
    ]),
  );
  const sectionId = Object.fromEntries(
    form.testSections.map((s) => [s.value, s.id]),
  );
  return {
    systemUserId: "",
    loginUserId: "",
    userLoginName: a.loginName,
    userPassword: a.password,
    confirmPassword: a.password,
    userFirstName: a.firstName,
    userLastName: a.lastName,
    expirationDate: form.expirationDate,
    timeout: "120",
    accountLocked: "N",
    accountDisabled: "N",
    accountActive: "Y",
    selectedRoles: a.globalRoles.map((n) => roleId[n]),
    selectedTestSectionLabUnits: Object.fromEntries(
      Object.entries(a.labRoles).map(([lab, names]) => [
        sectionId[lab],
        names.map((n) => roleId[n]),
      ]),
    ),
    selectedLabUnitRoles: [],
    testSectionId: "",
    allowCopyUserRoles: "N",
    systemUserIdToCopy: "",
  };
}

/** Raw save with the signed-in session; returns the HTTP status and body. */
export async function saveAccountApi(
  page: Page,
  a: Account,
): Promise<{ status: number; body: string }> {
  const r = await page.request.post(ACCOUNT_API, {
    headers: { "X-CSRF-Token": await csrf(page) },
    data: payloadFor(await blankForm(page), a),
  });
  return { status: r.status(), body: await r.text() };
}

/** Whether a save response means "saved" (the app answers 200 + redirect forward). */
export const wasSaved = (r: { status: number; body: string }) =>
  r.status === 200 && r.body.includes("redirect:/UnifiedSystemUser");

/**
 * Find the combined "<systemUserId>-<loginUserId>" key of an owned account. The
 * list endpoint is closed to this Role, so the system user is located by its
 * unique display name and the login id by reading candidate forms.
 */
export async function findCombinedId(
  page: Page,
  a: Account,
): Promise<string | null> {
  const users = await (await page.request.get(API + "/rest/users")).json();
  const hit = users.find(
    (u: { id: string; value: string }) =>
      u.value.toLowerCase() === `${a.lastName},${a.firstName}`.toLowerCase(),
  );
  if (!hit) return null;
  // Login ids of accounts created after the shared bootstrap start above 15.
  for (let login = 16; login < 400; login++) {
    const r = await page.request.get(`${ACCOUNT_API}?ID=${hit.id}-${login}`);
    if (r.status() !== 200) continue;
    const form = await r.json();
    if (form.userLoginName === a.loginName) return `${hit.id}-${login}`;
  }
  return null;
}

export async function readAccount(page: Page, combinedId: string) {
  const r = await page.request.get(`${ACCOUNT_API}?ID=${combinedId}`);
  expect(r.status()).toBe(200);
  return r.json();
}

/** How many system users carry exactly this display name (duplicate guard). */
export async function countByName(page: Page, a: Account) {
  const users = await (await page.request.get(API + "/rest/users")).json();
  return users.filter(
    (u: { value: string }) =>
      u.value.toLowerCase() === `${a.lastName},${a.firstName}`.toLowerCase(),
  ).length;
}

/** Real sign-in attempt in a fresh browser context (never reuses another session). */
export async function tryLogin(
  browser: Browser,
  loginName: string,
  password: string,
) {
  const context = await browser.newContext({
    baseURL: accounts().baseURL,
    ignoreHTTPSErrors: true,
    locale: "en",
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  await fillLoginForm(page, loginName, password);
  await page.locator('[data-cy="loginButton"]').click();
  const outcome = await Promise.race([
    page
      .waitForURL(accounts().baseURL + "/", { timeout: 20_000 })
      .then(() => "signed-in"),
    page
      .getByText(/invalid|incorrect|failed|not valid|disabled|locked/i)
      .first()
      .waitFor({ timeout: 20_000 })
      .then(() => "refused"),
  ]).catch(() => "undecided");
  const response: Response = await page.request.get(API + "/session");
  const session = await response.json();
  return { context, page, outcome, session };
}

/** Fill the real "Add User" form and press Save (the caller asserts the outcome). */
export async function fillAndSaveAddUser(page: Page, a: Account) {
  await page.locator("#login-name").fill(a.loginName);
  await page.locator("#login-password").fill(a.password);
  await page.locator("#login-repeat-password").fill(a.password);
  await page.locator("#first-name").fill(a.firstName);
  await page.locator("#last-name").fill(a.lastName);
  for (const role of a.globalRoles) {
    await page.locator("label").filter({ hasText: role }).first().click();
  }
  for (const [lab, roles] of Object.entries(a.labRoles)) {
    await page.getByRole("button", { name: "Add New Permission" }).click();
    const select = page.locator('select[id^="select-"]').last();
    await select.selectOption({ label: lab });
    // Role checkboxes of a lab-unit row are labelled "<roleElement>-<sectionId>".
    const key = await select.inputValue();
    for (const role of roles) {
      await page
        .locator(`label[for$="-${key}"]`)
        .filter({ hasText: new RegExp(`^${role}$`) })
        .click();
    }
  }
  await page.locator('[data-cy="saveButton"]').click();
}

export const ADD_SUCCESS = "User information added successfully.";
export const UPDATE_SUCCESS = "User information updated successfully.";
export const SERVER_ERROR = "Oops, Server error please contact administrator";

/** Save an edited existing account through the API using its own current form. */
export async function updateAccountApi(
  page: Page,
  combinedId: string,
  change: Record<string, unknown>,
) {
  const current = await readAccount(page, combinedId);
  const keep = [
    "systemUserId",
    "loginUserId",
    "userLoginName",
    "userPassword",
    "confirmPassword",
    "userFirstName",
    "userLastName",
    "expirationDate",
    "timeout",
    "accountLocked",
    "accountDisabled",
    "accountActive",
    "selectedRoles",
    "selectedTestSectionLabUnits",
    "systemUserLastupdated",
    "allowCopyUserRoles",
    "systemUserIdToCopy",
  ];
  const data: Record<string, unknown> = {
    selectedLabUnitRoles: [],
    testSectionId: "",
  };
  for (const key of keep) data[key] = current[key];
  Object.assign(data, change);
  const r = await page.request.post(ACCOUNT_API, {
    headers: { "X-CSRF-Token": await csrf(page) },
    data,
  });
  return { status: r.status(), body: await r.text() };
}
