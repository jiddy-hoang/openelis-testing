import { writeFileSync } from "node:fs";
import zlib from "node:zlib";
import {
  expect,
  type APIResponse,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { createOrderThroughUI, recordFixture, searchOrder } from "./orders";
import { API, evidence, rolePage } from "./ui";

// Helpers owned by Van for US05, US06 and US12. They never change the shared
// helpers (ui.ts, orders.ts); they only call them.

export const COLLECT_ORDER = "/order/clinical/collect";
export const RESULTS = "/Results";

export const PATIENT_REPORT =
  "/RoutineReport?type=patient&report=patientCILNSP_vreduit";

// A result between 12 and 16 is normal for the reception patient (female, 1985)
// in the locked 3.3.0 catalog; 19 is above the normal range but valid (0 - 30).
export const NORMAL_VALUE = "14.7";
export const ABNORMAL_VALUE = "19";

export type Row = Record<string, any>;

export type Prepared = {
  labNumber: string;
  analysisId: string;
  patientId: string;
  patient: { nationalId: string; firstName: string; lastName: string };
  value: string;
};

const BASE_FILTER = {
  testSectionId: "",
  fromDate: "",
  toDate: "",
  patientId: "",
};

export async function enterResultThroughUI(
  page: Page,
  labNumber: string,
  value: string,
) {
  await page.goto(RESULTS, { waitUntil: "domcontentloaded" });
  await page.locator("#unifiedResultsSearch").fill(labNumber);
  await page.getByRole("button", { name: "Load results", exact: true }).click();
  const input = page.locator(
    'input[id^="unifiedResultValue-"][id$="-primary"]',
  );
  await expect(input).toHaveCount(1);
  const id = (await input.getAttribute("id")) || "";
  const analysisId = /unifiedResultValue-(\d+)-primary/.exec(id)?.[1] || "";
  expect(analysisId, "analysis id must come from the result input").not.toBe(
    "",
  );
  await input.fill(value);
  const saved = page.waitForResponse(
    (r) =>
      r.url().includes(`/rest/results-entry/analysis/${analysisId}/result`) &&
      r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const response = await saved;
  expect(response.status(), (await response.text()).slice(0, 300)).toBe(200);
  await expect(page.getByText("Accepted by technician").first()).toBeVisible();
  return { analysisId };
}

/**
 * Reception "Prepare Samples" step. Without it an order stays at 1/3 steps
 * (Entered) and the Results page does not list it. The page pre-fills the
 * collection and received date/time, so saving is enough.
 */
export async function prepareSamplesThroughUI(
  page: Page,
  info: TestInfo,
  labNumber: string,
) {
  await page.goto(`${COLLECT_ORDER}?order=${encodeURIComponent(labNumber)}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByRole("heading", { name: "Prepare Samples" }).first(),
  ).toBeVisible();
  await expect(page.locator("#sampleType-0")).toHaveValue("4");
  await expect(page.locator("#collectionDate-0")).not.toHaveValue("");
  await expect(page.locator("#receivedDate-0")).not.toHaveValue("");
  const saved = page.waitForResponse(
    (r) =>
      r.url().includes("/rest/") &&
      ["POST", "PUT"].includes(r.request().method()) &&
      !/esig|notifications|presence/.test(r.url()),
  );
  await page
    .getByRole("button", { name: "Save and exit", exact: true })
    .click();
  const response = await saved;
  expect(response.status(), (await response.text()).slice(0, 300)).toBe(200);
  await attachJson(
    info,
    "prepared-order.json",
    await searchOrder(page, labNumber),
  );
  await evidence(page, info, "samples-prepared");
}

/** Reception (enter + prepare) -> Results, each with its own browser session. */
export async function prepareAwaitingValidation(
  browser: Browser,
  info: TestInfo,
  value: string,
): Promise<Prepared> {
  const reception = await rolePage(browser, "reception");
  let order;
  try {
    order = await createOrderThroughUI(reception.page, info);
    await prepareSamplesThroughUI(reception.page, info, order.labNumber);
  } finally {
    await reception.context.close();
  }
  const results = await rolePage(browser, "results");
  let analysisId = "";
  try {
    ({ analysisId } = await enterResultThroughUI(
      results.page,
      order.labNumber,
      value,
    ));
  } finally {
    await results.context.close();
  }
  const prepared: Prepared = {
    labNumber: order.labNumber,
    analysisId,
    patientId: order.patientId,
    patient: order.patient,
    value,
  };
  await recordFixture(info, { ...prepared, stage: "awaiting-validation" });
  return prepared;
}

export async function queueResponse(
  page: Page,
  from: string,
  to: string = from,
): Promise<APIResponse> {
  return page.request.get(API + "/rest/AccessionValidation", {
    params: { labNumberFrom: from, labNumberTo: to, ...BASE_FILTER },
  });
}

export async function queueRows(
  page: Page,
  from: string,
  to: string = from,
): Promise<Row[]> {
  const response = await queueResponse(page, from, to);
  expect(response.status(), (await response.text()).slice(0, 300)).toBe(200);
  const body = await response.json();
  return (body.resultList ?? body.rows ?? []) as Row[];
}

async function validationMenu(page: Page) {
  await page
    .getByRole("navigation", { name: "Side navigation" })
    .getByRole("link", { name: "Validation", exact: true })
    .click({ timeout: 10000 });
}

export async function openValidation(page: Page, search: string) {
  await validationMenu(page);
  await page.locator("#validationSearch").fill(search);
  const loaded = page.waitForResponse(
    (r) =>
      r.url().includes("/rest/AccessionValidation?") &&
      r.request().method() === "GET",
  );
  await page.getByRole("button", { name: "Load results", exact: true }).click();
  expect((await loaded).status()).toBe(200);
}

const VALIDATION_WRITE = /\/rest\/AccessionValidation(\/|\?|$)/;

/** Opens the row and presses "Validate & release"; returns the POST response. */
export async function releaseOneThroughUI(page: Page) {
  await page.getByRole("button", { name: "Expand Row" }).click();
  const posted = page.waitForResponse(
    (r) => VALIDATION_WRITE.test(r.url()) && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Validate & release", exact: true })
    .click();
  return posted;
}

/** Full Validation step with its own session: load by lab number and release. */
export async function releaseThroughValidation(
  browser: Browser,
  info: TestInfo,
  labNumber: string,
) {
  const validation = await rolePage(browser, "validation");
  try {
    await openValidation(validation.page, labNumber);
    const response = await releaseOneThroughUI(validation.page);
    expect(response.status(), (await response.text()).slice(0, 300)).toBe(200);
    expect(
      await queueRows(validation.page, labNumber),
      "a released analysis leaves the validation queue",
    ).toHaveLength(0);
  } finally {
    await validation.context.close();
  }
}

export async function attachJson(info: TestInfo, name: string, value: unknown) {
  const file = info.outputPath(name);
  writeFileSync(file, JSON.stringify(value, null, 2), "utf8");
  await info.attach(name, { path: file, contentType: "application/json" });
}

// ---------------------------------------------------------------- reports

export type ReportPdf = {
  text: string;
  bytes: number;
  downloadUrl: string;
  filename: string;
};

export async function generatePatientReport(
  page: Page,
  info: TestInfo,
  labNumber: string,
  label: string,
): Promise<ReportPdf> {
  await page.goto(PATIENT_REPORT, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Report By Lab Number" }).click();
  await page.locator("#from").fill(labNumber);
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 60_000 }),
    page.getByRole("button", { name: "Generate Printable Version" }).click(),
  ]);
  const file = info.outputPath(`${label}-ReportPrint.pdf`);
  await download.saveAs(file);
  const { readFileSync } = await import("node:fs");
  const buffer = readFileSync(file);
  await info.attach(`${label}-ReportPrint.pdf`, {
    path: file,
    contentType: "application/pdf",
  });
  expect(buffer.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  const text = pdfText(buffer);
  await info.attach(`${label}-pdf-text.txt`, {
    body: text,
    contentType: "text/plain",
  });
  return {
    text,
    bytes: buffer.length,
    downloadUrl: download.url(),
    filename: download.suggestedFilename(),
  };
}

function unescapePdf(value: string) {
  const named: Record<string, string> = {
    n: "\n",
    r: "\r",
    t: "\t",
    b: "\b",
    f: "\f",
  };
  return value.replace(/\\([0-7]{1,3}|[\s\S])/g, (_m, c: string) =>
    /^[0-7]+$/.test(c) ? String.fromCharCode(parseInt(c, 8)) : (named[c] ?? c),
  );
}

// The release image embeds a font whose 2-byte glyph ids are ASCII - 29, so a
// string such as "Results" is stored as NUL-prefixed codes. Plain strings are
// kept as they are.
function decodeString(raw: string) {
  const value = unescapePdf(raw);
  if (!value.includes("\u0000")) return value;
  let out = "";
  for (let i = 0; i + 1 < value.length; i += 2) {
    const code = value.charCodeAt(i) * 256 + value.charCodeAt(i + 1);
    out += code >= 3 && code <= 0x62 ? String.fromCharCode(code + 29) : " ";
  }
  return out;
}

/** Best-effort text of a PDF without extra dependencies (Flate + Tj/TJ). */
export function pdfText(buffer: Buffer): string {
  const source = buffer.toString("latin1");
  const pieces: string[] = [];
  const stream = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  while ((match = stream.exec(source))) {
    const start = match.index + match[0].length;
    const end = source.indexOf("endstream", start);
    if (end < 0) break;
    let content: string | null = null;
    for (const cut of [0, 1, 2]) {
      try {
        content = zlib
          .inflateSync(buffer.subarray(start, end - cut))
          .toString("latin1");
        break;
      } catch {
        // try the next trailing-byte cut
      }
    }
    if (content) {
      for (const t of content.matchAll(
        /\(((?:\\[\s\S]|[^\\)])*)\)\s*Tj|\[([^\]]*)\]\s*TJ/g,
      )) {
        const parts =
          t[1] !== undefined
            ? [t[1]]
            : [...(t[2] ?? "").matchAll(/\(((?:\\[\s\S]|[^\\)])*)\)/g)].map(
                (x) => x[1],
              );
        const joined = parts.join("");
        if (joined) pieces.push(decodeString(joined));
      }
    }
    stream.lastIndex = end;
  }
  return pieces.join(" ").replace(/\s+/g, " ").trim();
}

// The owner verifies the same pending analysis before and after the UI action.
// The restricted account never sends a synthetic release request.
export async function verifyBoundary(
  owner: Page,
  restricted: Page,
  info: TestInfo,
  labNumber: string,
  analysisId: string,
  mode: "results" | "other-lab",
) {
  const current = async () => {
    const rows = await queueRows(owner, labNumber);
    expect(rows).toHaveLength(1);
    expect(String(rows[0].analysisId)).toBe(String(analysisId));
    return rows[0];
  };
  const before = await current();
  await openValidation(owner, labNumber);
  await expect(
    owner.getByRole("row").filter({ hasText: labNumber }).first(),
  ).toBeVisible();
  await evidence(owner, info, "owner-pending");
  if (mode === "results") {
    await validationMenu(restricted);
    await expect(
      restricted.getByRole("heading", { name: "Access Denied", exact: true }),
    ).toBeVisible();
    await expect(restricted.locator("#validationSearch")).toBeHidden();
  } else {
    await openValidation(restricted, labNumber);
    await expect(
      restricted.getByText(/No Results found to be validated/i).first(),
    ).toBeVisible();
    await expect(restricted.getByRole("table")).toContainText(
      "There are no records to display",
    );
  }
  await expect(
    restricted.getByRole("row").filter({ hasText: labNumber }),
  ).toHaveCount(0);
  await expect(
    restricted.getByRole("button", { name: "Validate & release", exact: true }),
  ).toHaveCount(0);
  await evidence(restricted, info, "restricted-ui");
  const after = await current();
  expect(after.result).toEqual(before.result);
  expect(after.analysisLastupdated).toBeTruthy();
  expect(after.analysisLastupdated).toEqual(before.analysisLastupdated);
  await attachJson(info, "ui-check.json", {
    mode,
    labNumber,
    analysisId,
    observation:
      mode === "results" ? "Access Denied" : "No Results found to be validated",
    pendingBefore: 1,
    pendingAfter: 1,
    sameValue: true,
    sameVersion: true,
  });
}
