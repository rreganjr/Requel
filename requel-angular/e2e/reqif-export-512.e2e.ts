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
import { ReportListPage } from './pages/ReportEditorPage';

// #512: every project has the ReqIF generator. It takes no parameters, so Run & download gives the
// .reqif file at once.

const PROJECT_NAME = `e2e-reqif-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'ReqIF export #512 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('ReqIF export (#512)', () => {

  test('running ReqIF downloads a .reqif file', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    await listPage.goto(PROJECT_NAME);

    // The content is read from the download: Playwright can't always read back the body of a
    // response the page consumed as a blob.
    const [response, download] = await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${enc}/reports/`)
        && /\/run$/.test(r.url())),
      page.waitForEvent('download'),
      listPage.runFromList('ReqIF'),
    ]);
    expect(response.status()).toBe(200);
    const headers = await response.allHeaders();
    expect(headers['content-type'] ?? '', JSON.stringify(headers)).toContain('application/reqif+xml');
    expect(download.suggestedFilename()).toBe('ReqIF.reqif');
    const reqif = readFileSync(await download.path(), 'utf-8');
    expect(reqif, reqif.slice(0, 400)).toContain('<REQ-IF ');
    expect(reqif, reqif.slice(0, 600)).toContain(`<TITLE>${PROJECT_NAME}</TITLE>`);
    await expect(page.getByTestId('report-run-drawer')).not.toBeVisible();
    await expect(page.getByTestId('report-list-run-error')).not.toBeVisible();

    await page.close();
  });
});
