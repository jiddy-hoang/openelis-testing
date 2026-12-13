import {
  test,
  expect,
  type Browser,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { query } from "../support/tung-fixtures";
import { API, rolePage, evidence } from "../support/ui";
import {
  createOrderThroughUI,
  generatedNumber,
  expectOrderAbsent,
  recordFixture,
} from "../support/orders";

const endpoint = API + "/rest/AnalyzerResults";
// One private analyzer per case. Never connect a device or alter an existing result.
async function fixture(browser: Browser, info: TestInfo) {
  const reception = await rolePage(browser, "reception");
  try {
    const { labNumber: lab, patientId } = await createOrderThroughUI(
      reception.page,
      info,
    );
    const missing = await generatedNumber(reception.page);
    await expectOrderAbsent(reception.page, missing);
    expect(lab).toMatch(/^[A-Za-z0-9-]+$/);
    expect(patientId).toMatch(/^\d+$/);
    expect(missing).not.toEqual(lab);
    const ids = query(`
  BEGIN;
  SELECT id AS sample FROM sample WHERE accession_number='${lab}' AND order_progress_status='ENTERED' AND NOT EXISTS
    (SELECT 1 FROM sample_item WHERE samp_id=sample.id) AND EXISTS
    (SELECT 1 FROM sample_human WHERE samp_id=sample.id AND patient_id=${patientId}) \\gset
  INSERT INTO analyzer(id,name,is_active,status,last_updated)
   VALUES(nextval('analyzer_seq'),'ST08-${lab}',true,'ACTIVE',now()) RETURNING id AS instrument \\gset
  INSERT INTO sample_item(id,sort_order,status_id,samp_id,typeosamp_id,lastupdated)
   VALUES(nextval('sample_item_seq'),1,4,:sample,4,now()) RETURNING id AS item \\gset
  INSERT INTO analysis(id,sampitem_id,test_id,test_sect_id,status_id,revision,analysis_type,started_date,is_reportable,lastupdated)
   VALUES(nextval('analysis_seq'),:item,15,36,4,1,'ROUTINE',now(),'Y',now()) RETURNING id AS analysis \\gset
  INSERT INTO analyzer_results(id,analyzer_id,accession_number,test_name,test_id,result,test_result_type,status_id,iscontrol,last_updated,complete_date,raw_test_code,raw_result_value)
   VALUES(nextval('analyzer_results_seq'),:instrument,'${lab}','Hemoglobin',15,'14.2','N',1,false,now(),now(),'HGB','14.2') RETURNING id AS imported \\gset
  SELECT :instrument,:imported,:analysis;
  COMMIT;`);
    expect(ids).toMatch(/^\d+\|\d+\|\d+$/);
    const [instrument, id, analysis] = ids.split("|");
    const data = { instrument, id, analysis, lab, missing };
    await recordFixture(info, data);
    return data;
  } finally {
    await reception.context.close();
  }
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
function checkState(f: Fixture) {
  const state =
    query(`SELECT r.accession_number,r.test_id,r.result,r.status_id,a.id
 FROM analyzer_results r JOIN sample s ON s.accession_number=r.accession_number
 JOIN sample_item i ON i.samp_id=s.id JOIN analysis a ON a.sampitem_id=i.id AND a.test_id=r.test_id
 WHERE r.id=${f.id} AND r.analyzer_id=${f.instrument};`);
  expect(state).toBe([f.lab, "15", "14.2", "1", f.analysis].join("|"));
}
const url = (f: Fixture) => "/AnalyzerResults?id=" + f.instrument;
const input = (p: Page) => p.getByRole("textbox", { name: "Enter Lab Number" });
async function show(page: Page, f: Fixture) {
  const pending = page.waitForResponse((r) =>
    r.url().endsWith(endpoint + "?id=" + f.instrument),
  );
  await page.goto(url(f), { waitUntil: "domcontentloaded" });
  const response = await pending;
  expect(response.status()).toBe(200);
  const data = await response.json();
  await expect(input(page)).toBeVisible();
  expect(data.resultList).toHaveLength(1);
  const row = data.resultList.find(
    (r: { id: string }) => String(r.id) === f.id,
  );
  expect(row).toMatchObject({ accessionNumber: f.lab, testName: "Hemoglobin" });
  expect(String(row.testId)).toBe("15");
  expect(Number(row.result)).toBe(14.2);
  expect(row.placement).toMatchObject({
    state: "RESOLVED",
    accessionNumber: f.lab,
    proposedAnalysisId: f.analysis,
  });
  expect(row.rawTestCode).toBe("HGB");
  console.log(
    "S08_LINK",
    JSON.stringify({
      id: f.id,
      lab: f.lab,
      analysis: f.analysis,
      code: row.rawTestCode,
      result: row.result,
      state: row.placement.state,
    }),
  );
  await expect(
    page.getByTestId("LabNo").filter({ hasText: f.lab }),
  ).toBeVisible();
}
async function selectLab(page: Page, lab: string) {
  await input(page).fill(lab);
  await expect(input(page)).toHaveValue(lab);
  await page
    .getByTestId("content-wrapper")
    .getByRole("button", { name: "Search", exact: true })
    .click();
}
async function match(page: Page, f: Fixture) {
  const [found] = await Promise.all([
    page.waitForResponse((r) =>
      r.url().includes(endpoint + "?id=" + f.instrument + "&page="),
    ),
    selectLab(page, f.lab),
  ]);
  expect(found.status()).toBe(200);
  const list = (await found.json()).resultList;
  expect(list).toHaveLength(1);
  expect(list[0]).toMatchObject({
    id: f.id,
    testId: "15",
    accessionNumber: f.lab,
    rawTestCode: "HGB",
    placement: { state: "RESOLVED", proposedAnalysisId: f.analysis },
  });
  await expect(page.getByTestId("LabNo")).toHaveText(f.lab);
  await expect(
    page.getByTestId("sampleInfo").filter({ hasText: "Hemoglobin" }),
  ).toBeVisible();
  await expect(page.getByText("Matched", { exact: true })).toBeVisible();
  await expect(
    page.locator('[id="resultList' + f.id + '.result"]'),
  ).toHaveValue("14.20");
}
test("TC_S08_01 Analyser Import finds the requested Hemoglobin result", async ({
  browser,
}, info) => {
  const f = await fixture(browser, info);
  checkState(f);
  const { page, context } = await rolePage(browser, "import");
  try {
    await show(page, f);
    await match(page, f);
    checkState(f);
  } finally {
    await evidence(page, info, "import-match");
    await context.close();
  }
});
test("TC_S08_02 Unknown lab number preserves the current page and result", async ({
  browser,
}, info) => {
  const f = await fixture(browser, info);
  const { page, context } = await rolePage(browser, "import");
  try {
    await show(page, f);
    await match(page, f);
    // Team criterion for a page lookup miss. The manual does not specify an empty table.
    checkState(f);
    const before = page.url();
    const sample = page.getByTestId("sampleInfo");
    const snapshot = await sample.allTextContents();
    expect(snapshot.length).toBeGreaterThan(0);
    await evidence(page, info, "import-before-missing");
    const requestedPages: string[] = [];
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (u.pathname === endpoint && u.searchParams.has("page"))
        requestedPages.push(u.searchParams.get("page")!);
    });
    await selectLab(page, f.missing);
    // Let the synchronous Search handler and browser render complete.
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
    await expect(input(page)).toHaveValue(f.missing);
    await expect(page).toHaveURL(before);
    await expect(page.getByTestId("LabNo")).toHaveText(f.lab);
    await expect(sample).toHaveText(snapshot);
    await expect(page.getByText("Matched", { exact: true })).toBeVisible();
    await expect(
      page.locator('[id="resultList' + f.id + '.result"]'),
    ).toHaveValue("14.20");
    checkState(f);
    console.log(
      "S08_MISSING",
      JSON.stringify({
        missing: f.missing,
        displayed: f.lab,
        requestedPages,
        result: "14.20",
        state: "Matched",
      }),
    );
    expect(
      requestedPages.filter((n) => n !== "1"),
      "No navigation away from page 1",
    ).toEqual([]);
  } finally {
    await evidence(page, info, "import-missing");
    await context.close();
  }
});
test("TC_S08_03 Reports cannot read an imported result or change its state", async ({
  browser,
}, info) => {
  const f = await fixture(browser, info);
  checkState(f);
  const { page, context } = await rolePage(browser, "reports");
  try {
    const { ST_ADMIN_USER: user, ST_ADMIN_PASSWORD: password } = process.env;
    if (!user || !password)
      throw Error(
        "Set ST_ADMIN_USER and ST_ADMIN_PASSWORD for the local control with Admin and Analyser Import",
      );
    const ctx = await browser.newContext({
      baseURL: "https://localhost:18443",
      ignoreHTTPSErrors: true,
      locale: "en",
      serviceWorkers: "block",
    });
    const control = { context: ctx, page: await ctx.newPage() };
    try {
      await control.page.goto("/login", { waitUntil: "domcontentloaded" });
      await control.page.fill("#loginName", user);
      await control.page.fill("#password", password);
      await control.page.click('[data-cy="loginButton"]');
      await expect(
        control.page.getByRole("navigation", { name: "Side navigation" }),
      ).toBeVisible();
      const session = await (
        await control.page.request.get(API + "/session")
      ).json();
      expect(session.loginName).toBe(user);
      expect(session.roles).toEqual(
        expect.arrayContaining(["Global Administrator", "Analyser Import"]),
      );
      const menu = control.page.getByRole("navigation", {
        name: "Side navigation",
      });
      await menu
        .getByRole("button", { name: "Analyzers", exact: true })
        .click();
      await menu
        .getByRole("link", { name: "Analyzers List", exact: true })
        .click();
      await control.page
        .getByRole("searchbox", { name: "Search", exact: true })
        .last()
        .fill("ST08-" + f.lab);
      await control.page
        .getByRole("row")
        .filter({ hasText: "ST08-" + f.lab })
        .getByRole("button", { name: "Actions", exact: true })
        .click();
      await control.page
        .getByRole("menuitem", { name: "View results", exact: true })
        .click();
      await expect(
        control.page.getByTestId("LabNo").filter({ hasText: f.lab }),
      ).toBeVisible();
      await evidence(control.page, info, "import-control");
    } finally {
      await control.context.close();
    }
    const nav = page.getByRole("navigation", { name: "Side navigation" });
    await nav.getByRole("button", { name: "Analyzers", exact: true }).click();
    await nav
      .getByRole("link", { name: "Analyzers List", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Access Denied", exact: true }),
    ).toBeVisible();
    await evidence(page, info, "restricted-ui");
    await expect(page.locator("body")).not.toContainText(f.lab);
    await expect(page.getByTestId("LabNo")).toHaveCount(0);
    checkState(f);
  } finally {
    await context.close();
  }
});
