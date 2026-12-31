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
import { NewProjectPage } from './pages/NewProjectPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { createProject, deleteProject, loadDomain } from './fixtures/api-helper';

// #516: a new project starts from a domain chosen in the wizard; its base set and first question
// are there, and Project Domains lists the domain (#644), where another is previewed before it is added
// and an update is reviewed before it is applied.

const KEY = 'e2e-domain-514';
const FIXTURE = readFileSync(path.resolve(process.cwd(), 'e2e', 'fixtures', 'domain-514.xml'), 'utf-8');

test.beforeAll(async ({ request }) => {
  const result = await loadDomain(request, FIXTURE);
  expect(['LOADED', 'UNCHANGED']).toContain((result['entity'] as { outcome: string }).outcome);
});

test.describe('Domains in a project (#516)', () => {

  test('a project created from a domain gets its base set and first question', async ({ adminContext, request }) => {
    const name = `E2E Domain Project 516 ${Date.now()}`;
    const page = await adminContext.newPage();
    try {
      const wizard = new NewProjectPage(page);
      await wizard.goto();
      await wizard.startFrom('domain');
      await wizard.chooseDomain(KEY);
      await wizard.continueTo('details');
      await wizard.fillName(name);
      await wizard.continueTo('tags');
      await wizard.wizard.expectContinueLabel('Create project with domain');
      const added = page.waitForResponse(r => /\/api\/commands\/AddDomain/.test(r.url()));
      await wizard.create();
      expect(((await (await added).json()) as { entity: { outcome: string } }).entity.outcome).toBe('ADDED');

      await expect(page).toHaveURL(/\/projects\/[^/]+$/);

      const overview = new ProjectsPage(page);
      // the domain's first question is an issue on the project itself; the assistants may add
      // more issues to the base set's entities, so count at least one rather than exactly one
      await expect(page.getByTestId('workspace-open-issues')).toContainText(/\d+ open/);
      await overview.openTool('annotations');
      await expect(page.getByTestId('workspace-project-annotations').getByTestId('annotation-issue'))
        .toContainText('Is this self-hosted, or built on a site builder?');
      await expect(page.getByTestId('count-goals')).toContainText('1');

      await page.getByTestId('workspace-tool-domains').click();
      await expect(page.getByTestId(`project-domain-${KEY}`)).toContainText('Version 1 applied');

      await page.goto(`/projects/${encodeURIComponent(name)}/open-issues`);
      await expect(page.getByText('Is this self-hosted, or built on a site builder?')).toBeVisible();
    } finally {
      await deleteProject(request, name).catch(() => undefined);
    }
  });

  test('a domain is previewed before it is added, and an update reviewed before it is applied (#644)', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/AddDomain');
    const name = `E2E Project Domains 644 ${Date.now()}`;
    const key = 'e2e-domain-644';
    // A later version each run, since a server keeps the domains earlier runs loaded.
    const version = Math.floor(Date.now() / 1000);
    const load = (v: number) => loadDomain(request, FIXTURE.replace('key="e2e-domain-514" version="1"', `key="${key}" version="${v}"`)
      .replace('<name>E2E Domain 514</name>', '<name>E2E Domain 644</name>'));
    await load(version);
    await createProject(request, name, 'A project that adds a domain.');
    const page = await adminContext.newPage();
    try {
      await page.goto(`/projects/${encodeURIComponent(name)}`);
      await page.getByTestId('workspace-tool-domains').click();
      await page.getByTestId(`project-domain-preview-${key}`).click();
      await expect(page.getByTestId('domain-base-goals')).toContainText('Pages load fast');

      // The server gets another version while this one is on the screen.
      await load(version + 1);
      await page.getByTestId('project-domain-add').getByRole('button').click();
      await expect(page.getByTestId('project-domain-add-error')).toContainText('nothing was added');
      await expect(page.getByTestId('domain-version')).toHaveText(`Version ${version + 1}`);
      await page.getByTestId('project-domain-add').getByRole('button').click();
      await expect(page.getByTestId('domain-outcome-counts')).toContainText('4 new items');
      await expect(page.getByTestId('domain-outcome-counts')).toContainText('1 new question');

      await load(version + 2);
      await page.getByTestId('project-domain-back').click();
      await expect(page.getByTestId(`project-domain-available-${key}`)).toContainText(`Version ${version + 2} available`);
      await page.getByTestId(`project-domain-review-${key}`).getByRole('button').click();
      await expect(page.getByTestId('domain-update-versions')).toContainText(`Version ${version + 2}`);
      await page.getByTestId('domain-update-confirm').getByRole('button').click();
      await expect(page.getByTestId('domain-outcome')).toContainText('Updated E2E Domain 644');
      await expect(page.getByTestId('domain-outcome-counts')).toContainText('4 items matched');
      await expect(page.getByTestId(`project-domain-${key}`)).toContainText(`Version ${version + 2} applied`);

      await page.getByTestId('domain-outcome-issues').click();
      await expect(page.getByText('Is this self-hosted, or built on a site builder?')).toBeVisible();
    } finally {
      await page.close();
      await deleteProject(request, name).catch(() => undefined);
    }
  });
});
