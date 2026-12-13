// Fixtures for US04 (Results entry) @uyen.
// Preconditions only: the behaviour under test always runs through the real UI.
import {
  expect,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { API, csrf, rolePage } from "./ui";
import {
  SAVE_ORDER,
  createOrderThroughUI,
  generatedNumber,
  recordFixture,
} from "./orders";

// Locked 3.3.0 catalog (same as the US03 pilot): Whole Blood (4) + Hemoglobin (15),
// Hematology lab unit. Hemoglobin is a numeric test.
export const HEMOGLOBIN = {
  typeId: "4",
  typeName: "Whole Blood",
  testId: "15",
};

function today() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Order XML with one collected sample item, so the analysis exists and is workable. */
function sampleXml(typeId: string, testId: string) {
  const empty = (names: string[]) => names.map((n) => `${n}=''`).join(" ");
  const day = today();
  return (
    `<?xml version="1.0" encoding="utf-8"?><samples requiredBy=''>` +
    `<sample sampleID='1' typeId='${typeId}' sampleItemId='' ` +
    empty([
      "sampleTypeRequestId",
      "cultureSetNumber",
      "bodySite",
      "clientKey",
    ]) +
    ` date='${day}' time='09:00' ` +
    empty([
      "collector",
      "collectionConditions",
      "collectionMethod",
      "sampleTemperature",
      "specimenOrigin",
      "quantity",
      "uom",
    ]) +
    ` receivedDate='${day}' receivedTime='09:00' tests='${testId}' testSectionMap='' testSampleTypeMap='' panels='' rejected='false' rejectReasonId='' initialConditionIds='' ` +
    empty([
      "storageLocationId",
      "storageLocationType",
      "storagePositionCoordinate",
      "storageNotes",
      "gpsLatitude",
      "gpsLongitude",
      "gpsAccuracy",
      "gpsCaptureMethod",
      "container",
      "locationDetails",
    ]) +
    ` labPerformedSampling='false' receivedById='' arrivalCondition='' arrivalTemperature='' collectionLocationId='' qcType='' qcParentSampleIndex='' qcExpectedValue=''/></samples>`
  );
}

const letters = (n = 11) =>
  Array.from({ length: n }, () =>
    String.fromCharCode(65 + Math.floor(Math.random() * 26)),
  ).join("");

export type ResultsFixture = {
  labNumber: string;
  patient: { nationalId: string; firstName: string; lastName: string };
};

/**
 * A private Hematology order with one collected Whole Blood item and a Hemoglobin
 * analysis awaiting its first result. It is created by Reception (never by the
 * account under test); the order payload is captured from a real Reception UI save
 * and re-posted with a collected sample item and a fresh patient.
 */
export async function createAwaitingResultOrder(
  browser: Browser,
  info: TestInfo,
): Promise<ResultsFixture> {
  const reception = await rolePage(browser, "reception");
  try {
    const template = await createOrderThroughUI(reception.page, info);
    const labNumber = await generatedNumber(reception.page);
    const patient = {
      nationalId: template.patient.nationalId + "R",
      firstName: letters(),
      lastName: letters(),
    };
    const p = structuredClone(template.payload);
    Object.assign(p.patientProperties, {
      ...patient,
      patientPK: "",
      patientUpdateStatus: "ADD",
    });
    p.patientUpdateStatus = "ADD";
    p.sampleOrderItems.labNo = labNumber;
    p.sampleOrderItems.sampleId = "";
    p.sampleXML = sampleXml(HEMOGLOBIN.typeId, HEMOGLOBIN.testId);
    p.orderEntryOnly = false;
    const saved = await reception.page.request.post(SAVE_ORDER, {
      headers: { "X-CSRF-Token": await csrf(reception.page) },
      data: p,
    });
    expect(saved.status(), (await saved.text()).slice(0, 300)).toBe(200);
    await recordFixture(info, {
      stage: "awaiting-result-order",
      labNumber,
      patient,
      templateOrder: template.labNumber,
    });
    return { labNumber, patient };
  } finally {
    await reception.context.close();
  }
}

export type WorklistRow = {
  accessionNumber: string;
  testId: string;
  analysisId: string;
  analysisStatusId: string;
  rawResultValue?: string | null;
  resultValue?: string | null;
};

/** What the server holds for the lab number's Hemoglobin analysis (independent of the UI). */
export async function readWorklistRow(
  page: Page,
  labNumber: string,
): Promise<WorklistRow> {
  const r = await page.request.get(API + "/rest/LogbookResults", {
    params: { labNumber, doRange: "false", finished: "true" },
  });
  expect(r.status()).toBe(200);
  const body = await r.json();
  const rows = (body.testResult ?? []).filter(
    (t: WorklistRow) => t.accessionNumber === labNumber,
  );
  expect(rows, `one analysis expected for ${labNumber}`).toHaveLength(1);
  return rows[0];
}

/** Open the Results page on one lab number and return its worklist row. */
export async function openResultRow(page: Page, labNumber: string) {
  await page.goto("/Results", { waitUntil: "domcontentloaded" });
  const search = page.locator("#unifiedResultsSearch");
  await search.fill(labNumber);
  await search.press("Enter");
  const row = page.getByRole("row").filter({ hasText: labNumber });
  await expect(row).toBeVisible();
  return row;
}

export const resultInput = (page: Page) =>
  page.locator('input[id^="unifiedResultValue-"][id$="-primary"]');

/** Enter and save one value through the real Results UI (the tested action itself). */
export async function saveValue(page: Page, labNumber: string, value: string) {
  const row = await openResultRow(page, labNumber);
  await resultInput(page).fill(value);
  const saved = page.waitForResponse(
    (r) =>
      r.url().includes("/rest/results-entry/analysis/") &&
      r.request().method() === "POST",
  );
  await row.getByRole("button", { name: "Save", exact: true }).click();
  return { row, response: await saved };
}

/**
 * Release one saved result as Validation, through the Validation UI. Only the lab number
 * under test is loaded and the confirmation dialog must list exactly that order.
 */
export async function releaseThroughValidation(
  browser: Browser,
  labNumber: string,
) {
  const validation = await rolePage(browser, "validation");
  try {
    const page = validation.page;
    await page.goto("/ResultValidation?type=routine&test=", {
      waitUntil: "domcontentloaded",
    });
    const search = page.locator("#validationSearch");
    await search.fill(labNumber);
    await search.press("Enter");
    await page.getByRole("button", { name: "Release all clear (1)" }).click();
    const dialog = page.locator(".cds--modal.is-visible");
    await expect(dialog).toContainText(labNumber);
    await expect(dialog).toContainText("This 1 result is in the Clear lane");
    await dialog.getByRole("button", { name: /^Release all clear/ }).click();
    await expect(
      page.getByText("Nothing is waiting for validation."),
    ).toBeVisible();
  } finally {
    await validation.context.close();
  }
}
