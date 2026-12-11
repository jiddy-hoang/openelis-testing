// Fixtures for US09 (Pathology), US10 (Cytology) and US11 (CAPA) @trung.
// Preconditions only: the behaviour under test always runs through the real UI.
import {
  expect,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { API, csrf, rolePage, token } from "./ui";
import {
  SAVE_ORDER,
  createOrderThroughUI,
  generatedNumber,
  recordFixture,
} from "./orders";

export type Specialty = "pathology" | "cytology";

// Locked 3.3.0 catalog: Histopathology program 8 -> Pathology section 163,
// test 322 on "Histopathology specimen" (35). Cytology program 5 -> section 165,
// which has no test in the baseline catalog; ensureCytologyTest adds one owned
// catalog fixture (agreed with the team owner) on Fluid (33).
const SPEC = {
  pathology: {
    programId: "8",
    typeId: "35",
    typeName: "Histopathology specimen",
    firstStatus: "ACCESSIONED",
  },
  cytology: {
    programId: "5",
    typeId: "33",
    typeName: "Fluid",
    firstStatus: "PREPARING_SLIDES",
  },
} as const;
export const CYTOLOGY_TEST_NAME = "ST Cytology smear";

function today() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Order XML with one collected sample item, so the analysis carries its section. */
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

/** Idempotent: one owned Cytology-section test, created by st_admin if missing. */
export async function ensureCytologyTest(admin: Page): Promise<string> {
  const find = async () => {
    const r = await admin.request.get(API + "/rest/displayList/ALL_TESTS");
    expect(r.status()).toBe(200);
    const hit = (await r.json()).find((t: { value: string }) =>
      t.value.startsWith(CYTOLOGY_TEST_NAME),
    );
    return hit ? String(hit.id) : "";
  };
  const existing = await find();
  if (existing) return existing;
  const wad = {
    testNameEnglish: CYTOLOGY_TEST_NAME,
    testNameFrench: CYTOLOGY_TEST_NAME,
    testReportNameEnglish: CYTOLOGY_TEST_NAME,
    testReportNameFrench: CYTOLOGY_TEST_NAME,
    testSection: "165",
    panels: [],
    uom: "",
    loinc: "",
    resultType: "1",
    sampleTypes: [{ typeId: "33", tests: [{ id: "0" }] }],
    active: "Y",
    orderable: "Y",
    notifyResults: "N",
    inLabOnly: "N",
    antimicrobialResistance: "N",
    timeHolding: "",
  };
  const r = await admin.request.post(API + "/rest/TestAdd", {
    headers: { "X-CSRF-Token": await csrf(admin) },
    data: { jsonWad: JSON.stringify(wad) },
  });
  expect(r.status()).toBe(200);
  const created = await find();
  expect(created, "Cytology fixture test must exist after TestAdd").not.toBe(
    "",
  );
  return created;
}

/**
 * A private specialty case created by Reception (never by the account under test,
 * whose own records are always visible to it). The order payload is captured from a
 * real Reception UI save and re-posted with the specialty program and a collected
 * sample item; without the item the case has no analysis and no lab-unit scope.
 */
export async function createSpecialtyCase(
  browser: Browser,
  info: TestInfo,
  kind: Specialty,
) {
  const admin = await rolePage(browser, "admin");
  const reception = await rolePage(browser, "reception");
  try {
    const spec = SPEC[kind];
    const testId =
      kind === "pathology" ? "322" : await ensureCytologyTest(admin.page);
    const template = await createOrderThroughUI(reception.page, info);
    const labNumber = await generatedNumber(reception.page);
    // Names accept letters only; the national ID keeps the ST prefix for ownership.
    const letters = () =>
      Array.from({ length: 11 }, () =>
        String.fromCharCode(65 + Math.floor(Math.random() * 26)),
      ).join("");
    const patient = {
      nationalId: token(),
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
    p.sampleOrderItems.programId = spec.programId;
    p.sampleTypes = [{ id: spec.typeId, value: spec.typeName }];
    p.requestedSampleTypes = [
      {
        ...p.requestedSampleTypes[0],
        typeOfSampleId: spec.typeId,
        requestedTests: testId,
      },
    ];
    p.sampleXML = sampleXml(spec.typeId, testId);
    p.orderEntryOnly = false;
    const saved = await reception.page.request.post(SAVE_ORDER, {
      headers: { "X-CSRF-Token": await csrf(reception.page) },
      data: p,
    });
    expect(saved.status(), (await saved.text()).slice(0, 300)).toBe(200);
    const caseId = await findCaseId(admin.page, kind, labNumber);
    const fixture = {
      kind,
      labNumber,
      caseId,
      testId,
      patient,
      status: spec.firstStatus,
      templateOrder: template.labNumber,
    };
    await recordFixture(info, fixture);
    return fixture;
  } finally {
    await reception.context.close();
    await admin.context.close();
  }
}

export async function findCaseId(
  page: Page,
  kind: Specialty,
  labNumber: string,
): Promise<string> {
  const r = await page.request.get(`${API}/rest/${kind}/dashboard`, {
    params: { statuses: SPEC[kind].firstStatus, searchTerm: labNumber },
  });
  expect(r.status()).toBe(200);
  const rows = (await r.json()).items.filter(
    (i: { labNumber: string }) => i.labNumber === labNumber,
  );
  expect(rows, `exactly one ${kind} case for ${labNumber}`).toHaveLength(1);
  return String(rows[0].pathologySampleId);
}

/**
 * A private NCE with one corrective action. st_admin reports the NCE against a
 * Reception order (an NCE needs a specimen); st_reception records the action, as
 * /NCECorrectiveAction is a Reception/Validation module (st_admin gets 401).
 */
export async function createCapa(
  browser: Browser,
  info: TestInfo,
  opts: { assignee: string; dueDate: string; action: string },
) {
  const admin = await rolePage(browser, "admin");
  const reception = await rolePage(browser, "reception");
  try {
    const order = await createSpecialtyCase(browser, info, "pathology");
    const items = await (
      await admin.page.request.get(API + "/rest/nonconformevents", {
        params: { labNumber: order.labNumber },
      })
    ).json();
    const specimenId = items[0].sampleItems
      .map((i: { id: string }) => i.id)
      .join(",");
    const nceNumber = (
      await (
        await admin.page.request.get(API + "/rest/nce/generate-number")
      ).json()
    ).nceNumber;
    const reported = await admin.page.request.post(
      API + "/rest/reportnonconformingevent",
      {
        headers: { "X-CSRF-Token": await csrf(admin.page) },
        data: {
          nceNumber,
          reporterName: "System Test Admin",
          dateOfEvent: "12/10/2026",
          reportingUnit: "163",
          labOrderNumber: order.labNumber,
          specimenId,
          title: opts.action,
          description: opts.action,
          immediateAction: "contained",
          suspectedCauses: "system test",
          proposedAction: "system test",
          severity: "Minor",
          nceCategoryId: "1",
          nceTypeId: "1",
        },
      },
    );
    expect(await reported.json()).toEqual({ success: true });
    const form = await (
      await reception.page.request.get(API + "/rest/NCECorrectiveAction", {
        params: { nceNumber },
      })
    ).json();
    const saved = await reception.page.request.post(
      API + "/rest/NCECorrectiveAction",
      {
        headers: { "X-CSRF-Token": await csrf(reception.page) },
        data: {
          id: form.id,
          actionLog: [
            ...(form.actionLog || []),
            {
              correctiveAction: opts.action,
              actionType: "corrective",
              personResponsible: opts.assignee,
              dueDate: opts.dueDate,
            },
          ],
          dateCompleted: "",
          discussionDate: "",
        },
      },
    );
    expect(await saved.json()).toEqual({ success: true });
    const fixture = {
      nceNumber,
      nceId: String(form.id),
      labNumber: order.labNumber,
      ...opts,
    };
    await recordFixture(info, fixture);
    return fixture;
  } finally {
    await reception.context.close();
    await admin.context.close();
  }
}
