/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures/auth';
import { createProject, deleteProject } from './fixtures/api-helper';
import { ReportListPage, ReportRunDrawer } from './pages/ReportEditorPage';

// #496: every project has the Gherkin Features generator. Running it from the report list asks for its tag
// parameter, passes it on the run URL, and gives a .feature file. #636: the file is downloaded from the drawer.

const PROJECT_NAME = `e2e-gherkin-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Gherkin export #496 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Gherkin export (#496)', () => {

  test('running Gherkin Features asks for a tag and downloads a .feature file', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    await listPage.goto(PROJECT_NAME);

    await listPage.runFromList('Gherkin Features');
    const drawer = new ReportRunDrawer(page);
    await expect(page.getByLabel('Use case tag')).toBeVisible();
    await drawer.fill('tag', 'Smoke Test');

    // The run's response gives the status and headers; the browser download is the file the
    // user gets, so its content is read from there (Playwright can't always read back the body
    // of a response the page consumed as a blob).
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${enc}/reports/`)
        && r.url().includes('/run?tag=Smoke+Test')),
      drawer.submit(),
    ]);
    expect(response.status()).toBe(200);
    const headers = await response.allHeaders();
    expect(headers['content-type'] ?? '', JSON.stringify(headers)).toContain('text/x-gherkin');
    await expect(page.getByTestId('report-run-file')).toHaveText('Gherkin_Features.feature');
    await expect(page.getByTestId('report-run-sent')).toContainText('Smoke Test');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-run-download').click()]);
    expect(download.suggestedFilename()).toBe('Gherkin_Features.feature');
    const feature = readFileSync(await download.path(), 'utf-8');
    expect(feature, JSON.stringify(feature)).toContain('@smoke-test\nFeature: ');

    await page.close();
  });

  test('a generator with no parameters runs without asking', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    await listPage.goto(PROJECT_NAME);

    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${enc}/reports/`)
        && /\/run$/.test(r.url())),
      listPage.runFromList('Ticket (Markdown)'),
    ]);
    expect(response.status()).toBe(200);
    await expect(page.getByTestId('report-run-drawer')).not.toBeVisible();

    await page.close();
  });
});
