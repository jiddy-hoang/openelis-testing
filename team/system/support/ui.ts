import {
  expect,
  type Page,
  type TestInfo,
  type Browser,
} from "@playwright/test";
import { account, accounts } from "./accounts";

export const API = "/api/OpenELIS-Global";

/**
 * Fill the login form and prove both fields hold exactly the intended values before
 * submitting. The login page occasionally re-focuses its first field while it is being
 * filled and the password ends up appended to the login name; that submits wrong
 * credentials and looks like a failed login. Only the form fill is retried (never a
 * rejected login), and a form that cannot be filled correctly fails the test.
 */
export async function fillLoginForm(
  page: Page,
  username: string,
  password: string,
) {
  const loginName = page.locator("#loginName");
  const secret = page.locator("#password");
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.goto("/login", {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await expect(loginName).toBeVisible();
    await loginName.fill(username);
    await secret.fill(password);
    if (
      (await loginName.inputValue()) === username &&
      (await secret.inputValue()) === password
    )
      return;
  }
  await expect(loginName).toHaveValue(username);
  await expect(secret).toHaveValue(password);
}

export async function loginAs(page: Page, key: string) {
  const profile = account(key);
  await fillLoginForm(page, profile.username, profile.password);
  await page.locator('[data-cy="loginButton"]').click();
  await expect(page).toHaveURL(accounts().baseURL + "/", { timeout: 60_000 });
  await expect(
    page.getByRole("navigation", { name: "Side navigation" }),
  ).toBeVisible();
  await expect(page.locator("#loginName")).toBeHidden();
  const response = await page.request.get(API + "/session");
  expect(response.status()).toBe(200);
  const session = await response.json();
  expect(session.authenticated).toBe(true);
  expect(session.loginName).toBe(profile.username);
  expect(String(session.userId)).toBe(String(profile.systemUserId));
  const expected = [
    ...new Set([
      ...profile.expectedGlobalRoles,
      ...Object.values(profile.expectedLabRoles).flat(),
    ]),
  ].sort();
  expect([...session.roles].sort()).toEqual(expected);
  expect(session.userLabRolesMap || {}).toEqual(profile.expectedLabRoles);
  return session;
}

export async function rolePage(browser: Browser, key: string) {
  const context = await browser.newContext({
    baseURL: accounts().baseURL,
    ignoreHTTPSErrors: true,
    locale: "en",
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  await loginAs(page, key);
  return { context, page };
}

export async function csrf(page: Page): Promise<string> {
  const response = await page.request.get(API + "/session");
  expect(response.status()).toBe(200);
  const session = await response.json();
  expect(session.authenticated).toBe(true);
  expect(session.csrf).toBeTruthy();
  return session.csrf;
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: "User", exact: true }).click();
  await expect(page.locator('[data-cy="logOut"]')).toBeVisible();
  await page.locator('[data-cy="logOut"]').click();
  await expect(page.locator("#loginName")).toBeVisible({ timeout: 60_000 });
  const response = await page.request.get(API + "/session");
  expect(response.status()).toBe(200);
  expect((await response.json()).authenticated).toBe(false);
}

export async function evidence(page: Page, info: TestInfo, name: string) {
  const file = info.outputPath(name + ".png");
  await page.screenshot({ path: file, fullPage: true });
  await info.attach(name, { path: file, contentType: "image/png" });
}

export function token() {
  return (
    "ST" +
    Date.now().toString(36).toUpperCase() +
    Math.random().toString(36).slice(2, 6).toUpperCase()
  );
}
