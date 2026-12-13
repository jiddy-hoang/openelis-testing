// Reuse the PDF reader and UI flow from system/van without requiring that branch at runtime.
import zlib from "node:zlib";
import { expect, type Page, type TestInfo } from "@playwright/test";
export const PATIENT_REPORT =
  "/RoutineReport?type=patient&report=patientCILNSP_vreduit";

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
