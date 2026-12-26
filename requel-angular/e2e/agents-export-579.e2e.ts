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
import { createActor, createProject, deleteProject } from './fixtures/api-helper';
import { ReportListPage } from './pages/ReportEditorPage';


// #579: every project has the AGENTS generator. It takes no parameters, so Run & download gives
// AGENTS.md at once, ready to drop in a code repository.

const PROJECT_NAME = `e2e-agents-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'AGENTS export #579 e2e project. A second sentence.');
  await createActor(request, PROJECT_NAME, 'Shopper', 'Someone who buys. Signed in or not.');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('AGENTS export (#579)', () => {

  test('running AGENTS downloads AGENTS.md with its five sections', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    await listPage.goto(PROJECT_NAME);

    const [response, download] = await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${enc}/reports/`)
        && /\/run$/.test(r.url())),
      page.waitForEvent('download'),
      listPage.runFromList('AGENTS'),
    ]);
    expect(response.status()).toBe(200);
    expect(download.suggestedFilename()).toBe('AGENTS.md');
    const md = readFileSync(await download.path(), 'utf-8');
    expect(md.startsWith(`# AGENTS.md: ${PROJECT_NAME}\n`), md).toBe(true);
    expect(md.split('\n').filter(l => l.startsWith('## '))).toEqual(
      ['## Purpose', '## Actors', '## Rules', '## Citing requirements']);
    expect(md).toMatch(/- AC-\w+ Shopper: Someone who buys\.\n/);
    expect(md).toContain(`requel://projects/${PROJECT_NAME}/content`);
    await page.close();
  });
});
