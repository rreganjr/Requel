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
import { test, expect } from './fixtures/auth';
import { createProject, deleteProject } from './fixtures/api-helper';
import { ReportListPage } from './pages/ReportEditorPage';

// #496: every project has the Gherkin Features generator. Running it from the document list asks
// for its tag parameter, passes it on the run URL, and downloads a .feature file.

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
    const dialog = page.getByTestId('report-run-dialog');
    await expect(dialog).toBeVisible();
    await page.getByTestId('report-run-param-tag').fill('Smoke Test');

    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${enc}/reports/`)
        && r.url().includes('/run?tag=Smoke+Test')),
      page.getByTestId('report-run-submit').click(),
    ]);
    expect(response.status()).toBe(200);
    // allHeaders(): headers() can leave out headers Chromium reports separately.
    const headers = await response.allHeaders();
    const feature = await response.text();
    const seen = `headers ${JSON.stringify(headers)}\nbody:\n${feature}`;
    expect(feature, seen).toContain('@smoke-test\nFeature: ');
    expect(headers['content-type'] ?? '', seen).toContain('text/x-gherkin');
    expect(headers['content-disposition'] ?? '', seen).toContain('.feature"');
    await expect(dialog).not.toBeVisible();
    await expect(page.getByTestId('report-list-error')).not.toBeVisible();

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
    await expect(page.getByTestId('report-run-dialog')).not.toBeVisible();

    await page.close();
  });
});
