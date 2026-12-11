import {
  expect,
  type Page,
  type TestInfo,
  type Browser,
} from "@playwright/test";
import { account, accounts } from "./accounts";

export const API = "/api/OpenELIS-Global";

export async function loginAs(page: Page, key: string) {
  const profile = account(key);
  await page.goto("/login", { waitUntil: "domcontentloaded", timeout: 30_000 });
  await expect(page.locator("#loginName")).toBeVisible();
  await page.locator("#loginName").fill(profile.username);
  await page.locator("#password").fill(profile.password);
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
