import { expect, type Page, type TestInfo } from "@playwright/test";
import { API, token } from "./ui";

export const ENTER_ORDER = "/order/clinical/enter";
export const SAVE_ORDER = API + "/rest/SamplePatientEntry";

export async function openNewOrder(page: Page) {
  // Follow the application's router through the real menu. A hard reload here
  // needlessly re-fetches the large application bundle after login.
  const nav = page.getByRole("navigation", { name: "Side navigation" });
  await nav.getByRole("button", { name: "Order", exact: true }).click();
  await nav
    .getByRole("button", { name: "Add Clinical Order", exact: true })
    .click();
  await nav.getByRole("link", { name: "Enter Order", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(ENTER_ORDER + "$"));
  await expect(page.locator("#labNumber")).not.toHaveValue("");
  return page.locator("#labNumber").inputValue();
}

export async function selectHematologyTest(page: Page) {
  const section = page.getByTestId("order-sample-test-section");
  // The locked 3.3.0 catalog: Whole Blood (4), Hemoglobin (15), Hematology.
  // Reset the unselected control before choosing: the browser may visually show
  // the sole option although React has not yet received a selection event.
  await section.locator("#sampleType-0").selectOption("");
  await section.locator("#sampleType-0").selectOption({ label: "Whole Blood" });
  const label = section.locator('label[for="test-0-15"]');
  await expect(label).toHaveCount(1);
  await expect(label).toContainText("Hemoglobin");
  await label.click();
  await expect(section.locator("#test-0-15")).toBeChecked();
}

export async function searchOrder(page: Page, labNumber: string) {
  const response = await page.request.get(API + "/rest/order/search", {
    params: { labNumber },
  });
  expect(response.status()).toBe(200);
  return response.json();
}

export async function expectOrderAbsent(page: Page, labNumber: string) {
  const response = await page.request.get(API + "/rest/order/search", {
    params: { labNumber },
  });
  // OrderSearchRestController.searchOrder explicitly returns 404 for no match.
  // A timeout, 403 or 500 must never count as proof that no order was saved.
  expect(response.status(), `Expected no saved order for ${labNumber}`).toBe(
    404,
  );
}

export async function generatedNumber(page: Page): Promise<string> {
  const response = await page.request.get(
    API + "/rest/SampleEntryGenerateScanProvider",
  );
  expect(response.status()).toBe(200);
  const number = (await response.json()).body;
  expect(typeof number).toBe("string");
  expect(number).not.toBe("");
  return number;
}

export async function recordFixture(info: TestInfo, fixture: unknown) {
  await info.attach("owned-fixture.json", {
    body: JSON.stringify(fixture, null, 2),
    contentType: "application/json",
  });
}

export async function createOrderThroughUI(page: Page, info: TestInfo) {
  const labNumber = await openNewOrder(page);
  const nationalId = token();
  const letters = () =>
    Array.from({ length: 11 }, () =>
      String.fromCharCode(65 + Math.floor(Math.random() * 26)),
    ).join("");
  const patient = {
    nationalId,
    firstName: letters(),
    lastName: letters(),
    birthDate: "05/05/1985",
    gender: "F",
  };
  await recordFixture(info, {
    labNumber,
    patient,
    expectedTest: { id: "15", name: "Hemoglobin" },
    stage: "before-save",
  });
  const section = page.getByTestId("patient-search-section");
  await section
    .getByRole("button", { name: "New Patient", exact: true })
    .click();
  await section.locator("#nationalId").fill(patient.nationalId);
  await section.locator("#firstName").fill(patient.firstName);
  await section.locator("#lastName").fill(patient.lastName);
  await section
    .getByRole("textbox", { name: "Date of Birth" })
    .fill(patient.birthDate);
  await section
    .locator("#create_patient_gender label")
    .filter({ hasText: "Female" })
    .click();
  await selectHematologyTest(page);
  const saved = page.waitForResponse(
    (r) => r.url().endsWith(SAVE_ORDER) && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Save and exit", exact: true })
    .click();
  const response = await saved;
  const payload = response.request().postDataJSON();
  expect(response.status(), (await response.text()).slice(0, 400)).toBe(200);
  await expect(page.locator("tr.order-highlighted")).toContainText(labNumber);
  const persisted = await searchOrder(page, labNumber);
  expect(persisted.labNumber).toBe(labNumber);
  expect(persisted.patientProperties?.nationalId).toBe(patient.nationalId);
  expect(persisted.patientProperties?.firstName).toBe(patient.firstName);
  expect(persisted.patientProperties?.lastName).toBe(patient.lastName);
  expect(persisted.patientProperties?.gender).toBe(patient.gender);
  expect(persisted.progressStatus).toBe("ENTERED");
  expect(persisted.stepProgress).toEqual({
    enter: true,
    collect: false,
    label: false,
    qa: false,
  });
  const patientId = String(persisted.patientProperties?.patientPK || "");
  expect(patientId).not.toBe("");
  await recordFixture(info, {
    labNumber,
    patientId,
    patient,
    stage: "persisted",
  });
  return { labNumber, patient, patientId, payload, persisted };
}
