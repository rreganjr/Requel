import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures/auth';
import { addUserStakeholder, createProject, deleteProject, createReport, deleteReport, ReportFixture, itemIdFromUrl } from './fixtures/api-helper';
import { ReportListPage, ReportEditorPage, ReportRunDrawer } from './pages/ReportEditorPage';
import { reloadAndWaitForGet } from './helpers/navigation';

const PROJECT_NAME = `e2e-reports-${Date.now()}`;
let reportToCleanup: ReportFixture | null = null;

// Minimal valid XSLT 1.0 — produces an HTML page from any XML input.
const MINIMAL_XSLT = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">',
  '  <xsl:template match="/">',
  '    <html><body><p>E2E Test Report</p></body></html>',
  '  </xsl:template>',
  '</xsl:stylesheet>',
].join('\n');

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Reports E2E test project');
  // Someone who can see the project but not change it.
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.afterEach(async ({ request }) => {
  if (reportToCleanup) {
    try { await deleteReport(request, reportToCleanup); } catch { /* may already be deleted by test */ }
    reportToCleanup = null;
  }
});

test.describe('Report generator management', () => {

  test('report list hides New report template when edit permission is absent', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);

    await page.route(`**/api/projects/${encodeURIComponent(PROJECT_NAME)}/my-permissions`, async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          isStakeholder: true,
          canCreateProjects: false,
          permissions: {},
        }),
      });
    });

    await listPage.goto(PROJECT_NAME);
    await listPage.expectNewButtonHidden();

    await page.close();
  });

  test('empty report list shows empty-state message', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);

    await page.route(`**/api/projects/${encodeURIComponent(PROJECT_NAME)}/reports`, async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });

    await listPage.goto(PROJECT_NAME);
    await listPage.expectEmptyState();

    await page.close();
  });

  test('report list load failure shows error banner', async ({ adminContext, apiErrors }) => {
    apiErrors.expect(500, '/reports');
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);

    await page.route(`**/api/projects/${encodeURIComponent(PROJECT_NAME)}/reports`, async route => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'INTERNAL_ERROR',
          message: 'boom',
        }),
      });
    });

    await listPage.goto(PROJECT_NAME);
    await listPage.expectLoadError('Failed to load the reports.');

    await page.close();
  });

  test('run report from list failure shows the error with its report', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(500, '/run');
    const reportName = `e2e-report-run-list-${Date.now()}`;
    const report = await createReport(request, PROJECT_NAME, reportName, MINIMAL_XSLT);
    reportToCleanup = report;

    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);

    await page.route(`**/api/projects/${encodeURIComponent(PROJECT_NAME)}/reports/${report.id}/run`, async route => {
      await route.fulfill({
        status: 500,
        contentType: 'text/plain',
        body: 'boom',
      });
    });

    await listPage.goto(PROJECT_NAME);
    await listPage.runFromList(reportName);
    await listPage.expectError(reportName, "The server didn't say why.");

    await page.close();
  });

  // #275: a run the server refuses with a reason (422 REPORT_FAILED) shows that reason.
  test('run report from list shows the server\'s reason when it gives one', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(422, '/run');
    const reportName = `e2e-report-run-reason-${Date.now()}`;
    const report = await createReport(request, PROJECT_NAME, reportName, MINIMAL_XSLT);
    reportToCleanup = report;
    const reason = 'The report references step STP_9, which is not in the project.';

    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);

    await page.route(`**/api/projects/${encodeURIComponent(PROJECT_NAME)}/reports/${report.id}/run`, async route => {
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'REPORT_FAILED', message: `Report "${reportName}" failed: ${reason}` }),
      });
    });

    await listPage.goto(PROJECT_NAME);
    await listPage.runFromList(reportName);
    await listPage.expectError(reportName, reason);

    await page.close();
  });

  test('create report → appears in report list', async ({ adminContext, request }) => {
    const reportName = `e2e-report-create-${Date.now()}`;
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    const editorPage = new ReportEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickNewReport();

    await editorPage.fillName(reportName);
    await editorPage.fillText(MINIMAL_XSLT);
    // saveNew() uses waitUntil:'commit' — report-editor uses replaceUrl:true on create
    await editorPage.saveNew();

    reportToCleanup = { id: await itemIdFromUrl(request, page.url()), version: 0, name: reportName, projectName: PROJECT_NAME };

    await listPage.goto(PROJECT_NAME);
    await listPage.expectReportInTable(reportName);

    await page.close();
  });

  test('edit report name → persists after reload', async ({ adminContext, request }) => {
    const reportName = `e2e-report-edit-${Date.now()}`;
    const newName = `e2e-report-edited-${Date.now()}`;
    const report = await createReport(request, PROJECT_NAME, reportName, MINIMAL_XSLT);
    reportToCleanup = report; // id is stable across rename; cleanup uses id not name

    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    const editorPage = new ReportEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickEdit(reportName);

    await editorPage.fillName(newName);
    await editorPage.save();

    await reloadAndWaitForGet(page, r => /\/reports\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectNameValue(newName);

    await page.close();
  });

  test('run report → report generated', async ({ adminContext, request }) => {
    const reportName = `e2e-report-run-${Date.now()}`;
    const report = await createReport(request, PROJECT_NAME, reportName, MINIMAL_XSLT);
    reportToCleanup = report;

    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    const editorPage = new ReportEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickEdit(reportName);

    // run() waits for the GET …/reports/{id}/run response via waitForResponse.
    // The service uses native fetch (includes Bearer token), so Playwright
    // captures it at the browser network level like any other HTTP call.
    await editorPage.run();

    // No error message should be visible after a successful run
    await expect(page.getByTestId('report-run-failed')).not.toBeVisible();

    await page.close();
  });

  test('delete report → removed from list', async ({ adminContext, request }) => {
    const reportName = `e2e-report-delete-${Date.now()}`;
    await createReport(request, PROJECT_NAME, reportName);
    reportToCleanup = null; // test deletes it

    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    const editorPage = new ReportEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickEdit(reportName);

    await editorPage.delete();

    await listPage.expectReportNotInTable(reportName);

    await page.close();
  });

});

// #316: the server reads null as "leave it as it is", so clearing sends ''. Before the fix the
// report editor sent null, which (once the command guards text) would keep the old template.
test.describe('Clearing the template (#316)', () => {
  test('clear report template → stays empty after save and reload', async ({ adminContext, request }) => {
    const reportName = `e2e-report-clear-${Date.now()}`;
    const report = await createReport(request, PROJECT_NAME, reportName, MINIMAL_XSLT);
    reportToCleanup = report;

    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    const editorPage = new ReportEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickEdit(reportName);
    await editorPage.expectNameValue(reportName);

    await editorPage.fillText('');
    await editorPage.save();

    await reloadAndWaitForGet(page, r => /\/reports\/[A-Z]{2}-\w{6}$/.test(r.url()));
    // The name check waits for the form to populate, so the empty check can't pass early.
    await editorPage.expectNameValue(reportName);
    await expect(page.locator('#text')).toHaveValue('');

    await page.close();
  });
});

// #636: what each report is, and one way to run it from the list and from the editor.
test.describe('Choosing and running a report (#636)', () => {
  /** A template whose output says what it was given, and whose file type only a run tells. */
  const PARAMETER_XSLT = [
    '<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">',
    '  <xsl:output method="text" media-type="text/markdown"/>',
    '  <xsl:param name="audience" select="\'everyone\'"/>',
    '  <xsl:param name="edition" select="\'first\'"/>',
    '  <xsl:template match="/">For <xsl:value-of select="$audience"/>, <xsl:value-of select="$edition"/> edition</xsl:template>',
    '</xsl:stylesheet>',
  ].join('\n');

  test('every bundled report says what it is and the file it gives', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await new ReportListPage(page).goto(PROJECT_NAME);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reports');
    const rows = page.getByTestId('report-list-row');
    await expect(rows.first()).toBeVisible();
    // A new project has all of them. One added to the server without a description here shows up as this.
    const types = await page.getByTestId('report-list-type').allTextContents();
    expect(types.length).toBeGreaterThanOrEqual(9);
    expect(types.every(t => /^\s*\.\w+\s*$/.test(t)), types.join()).toBe(true);
    await expect(rows.filter({ hasText: 'ReqIF' }).getByTestId('report-list-type')).toHaveText('.reqif');
    // Someone who can only read the project can run them.
    const [download] = await Promise.all([page.waitForEvent('download'),
      rows.filter({ hasText: 'HTML Specification' }).getByTestId('report-list-run').click()]);
    expect(download.suggestedFilename()).toBe('HTML_Specification.html');
    await page.close();
  });

  test('a custom report asks for its parameters, runs once, and downloads the same file again', async ({ adminContext, request }) => {
    const reportName = `e2e-report-params-${Date.now()}`;
    reportToCleanup = await createReport(request, PROJECT_NAME, reportName, PARAMETER_XSLT);
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    const drawer = new ReportRunDrawer(page);
    let runs = 0;
    page.on('request', r => { if (/\/reports\/\d+\/run/.test(r.url())) runs++; });

    await listPage.goto(PROJECT_NAME);
    await listPage.searchFor(reportName);
    await expect(page.getByTestId('report-list-type')).toHaveText('Template-defined');
    await listPage.runFromList(reportName);
    await drawer.expectOpen('audience');
    await drawer.fill('audience', ' the board ');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('report-run-file')).toHaveText(new RegExp(`${reportName}\\.md$`));
    await expect(page.getByTestId('report-run-sent')).toContainText('the board');
    await expect(page.getByTestId('report-run-download').locator('button')).toBeFocused();
    for (let i = 0; i < 2; i++) {
      const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
      expect(readFileSync(await download.path(), 'utf-8')).toContain('For the board, first edition');
    }
    expect(runs).toBe(1);

    await page.getByTestId('report-run-edit').click();
    await expect(page.getByTestId('report-run-param-audience')).toHaveValue(' the board ');
    await drawer.fill('edition', 'second');
    await drawer.submit();
    await expect(page.getByTestId('report-run-sent')).toContainText('second');
    expect(runs).toBe(2);
    await page.keyboard.press('Escape');
    await expect(drawer.panel).toHaveCount(0);
    await expect(page.getByTestId('report-list-run').locator('button')).toBeFocused();
    await page.close();
  });

  test('the editor runs the saved template and keeps what is not saved', async ({ adminContext, request }) => {
    const reportName = `e2e-report-saved-${Date.now()}`;
    reportToCleanup = await createReport(request, PROJECT_NAME, reportName, PARAMETER_XSLT);
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    const editorPage = new ReportEditorPage(page);
    const drawer = new ReportRunDrawer(page);
    await page.goto(`/projects/${encodeURIComponent(PROJECT_NAME)}/reports/${reportToCleanup.id}`);
    await editorPage.expectNameValue(reportName);
    await editorPage.fillText('Not a template at all');
    await expect(page.getByTestId('report-saved-note')).toBeVisible();
    await page.getByTestId('report-run').click();
    await expect(page.getByTestId('report-run-saved-note')).toBeVisible();
    await drawer.submit();
    await expect(page.getByTestId('report-run-file')).toBeVisible();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-run-download').click()]);
    expect(readFileSync(await download.path(), 'utf-8')).toContain('For everyone, first edition');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('#text')).toHaveValue('Not a template at all');
    await page.close();
  });

  test('the list works in a narrow window, and a template comes back to its row', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    await new ReportListPage(page).goto(PROJECT_NAME);
    const row = page.getByTestId('report-list-row').filter({ hasText: 'HTML Specification' });
    const run = row.getByRole('button', { name: 'Run & download: HTML Specification' });
    await expect(row.getByTestId('report-list-type')).toBeInViewport({ ratio: 1 });
    await expect(run).toBeInViewport({ ratio: 1 });
    await expect(row.getByTestId('report-list-menu')).toBeInViewport({ ratio: 1 });
    await Promise.all([page.waitForEvent('download'), run.click()]);
    await expect(run).toBeFocused();
    await row.getByTestId('report-list-menu').click();
    await page.getByRole('menuitem', { name: 'View template' }).click();
    await page.waitForURL(/\/reports\/RP-\w{6}/);
    await page.goBack();
    await expect(row.getByRole('link', { name: 'HTML Specification', exact: true })).toBeFocused();
    await page.close();
  });

  test('a run that fails keeps what was typed and can be tried again', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(422, '/run');
    const reportName = `e2e-report-retry-${Date.now()}`;
    reportToCleanup = await createReport(request, PROJECT_NAME, reportName, PARAMETER_XSLT);
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    const drawer = new ReportRunDrawer(page);
    await page.route(`**/reports/${reportToCleanup.id}/run?*`, route => route.fulfill({ status: 422, contentType: 'application/json',
      body: JSON.stringify({ error: 'REPORT_FAILED', message: `Report "${reportName}" failed: The report references step STP_9.` }) }), { times: 1 });
    await listPage.goto(PROJECT_NAME);
    await listPage.runFromList(reportName);
    await drawer.expectOpen('audience');
    await drawer.fill('audience', 'auditors');
    await drawer.submit();
    await expect(page.getByTestId('report-run-error')).toContainText('The report references step STP_9.');
    await expect(page.getByTestId('report-run-param-audience')).toHaveValue('auditors');
    await expect(page.getByTestId('report-run-submit')).toHaveText('Try again');
    await expect(page.getByTestId('report-run-submit').locator('button')).toBeFocused();
    await drawer.submit();
    await expect(page.getByTestId('report-run-sent')).toContainText('auditors');
    await page.close();
  });
});
