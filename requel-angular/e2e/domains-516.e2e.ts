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
import * as path from 'path';
import { test, expect } from './fixtures/auth';
import { ProjectsPage } from './pages/ProjectsPage';
import { deleteProject, loadDomain } from './fixtures/api-helper';

// #516: a new project starts from a domain checked in the wizard; its base set and first question
// are there, and the overview lists the domain.

const KEY = 'e2e-domain-514';

test.beforeAll(async ({ request }) => {
  const result = await loadDomain(request,
    readFileSync(path.resolve(process.cwd(), 'e2e', 'fixtures', 'domain-514.xml'), 'utf-8'));
  expect(['LOADED', 'UNCHANGED']).toContain((result['entity'] as { outcome: string }).outcome);
});

test.describe('Domains in a project (#516)', () => {

  test('a project created with a domain checked gets its base set and first question', async ({ adminContext, request }) => {
    const name = `E2E Domain Project 516 ${Date.now()}`;
    const page = await adminContext.newPage();
    try {
      await page.goto('/projects/new');
      await page.locator('#name').fill(name);
      const [created] = await Promise.all([
        page.waitForResponse(r => /\/api\/commands\/EditProject/.test(r.url())),
        page.getByTestId('wizard-continue').locator('button').click(),
      ]);
      expect(created.ok()).toBe(true);

      await expect(page.getByTestId('wizard-panel-domains')).toBeVisible();
      await page.getByTestId(`project-domain-${KEY}`).click();
      const [added] = await Promise.all([
        page.waitForResponse(r => /\/api\/commands\/AddDomain/.test(r.url())),
        page.getByTestId('wizard-continue').locator('button').click(),
      ]);
      expect(added.ok()).toBe(true);
      expect(((await added.json()) as { entity: { outcome: string } }).entity.outcome).toBe('ADDED');

      // Tags, then done: the wizard leaves for the overview
      while (await page.getByTestId('wizard-continue').count() > 0) {
        await page.getByTestId('wizard-continue').locator('button').click();
        await page.waitForTimeout(200);
      }
      await expect(page).toHaveURL(/\/projects\/[^/]+$/);

      const overview = new ProjectsPage(page);
      await overview.openTool('domains');
      await expect(page.getByTestId(`workspace-domain-${KEY}`)).toContainText('version 1');
      // the domain's first question is an issue on the project itself; the assistants may add
      // more issues to the base set's entities, so count at least one rather than exactly one
      await expect(page.getByTestId('workspace-open-issues')).toContainText(/\d+ open/);
      await overview.openTool('annotations');
      await expect(page.getByTestId('workspace-project-annotations').getByTestId('annotation-issue'))
        .toContainText('Is this self-hosted, or built on a site builder?');
      await expect(page.getByTestId('count-goals')).toContainText('1');

      await page.goto(`/projects/${encodeURIComponent(name)}/open-issues`);
      await expect(page.getByText('Is this self-hosted, or built on a site builder?')).toBeVisible();
    } finally {
      await deleteProject(request, name).catch(() => undefined);
    }
  });
});
