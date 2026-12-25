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
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import { createActor, createImportFixture, createProject, createUseCase, deleteProject } from './fixtures/api-helper';

// #587: the e2e server runs with AI off, so Propose a model on the Model page says why it can't
// run. A ready proposal from the dev fixture is reviewed: each element and relationship shows its
// reason, the requirement key it comes from and what was invented; the external email system is
// excluded, the rest applied, and the Model page lists what was created.

const PROJECT_NAME = `e2e-model-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Propose a model #587 e2e project');
  const clerk = await createActor(request, PROJECT_NAME, 'Clerk');
  await createUseCase(request, PROJECT_NAME, 'Check out', 'A clerk rings up a sale.', clerk.name);
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

const candidate = (page: Page, name: string) =>
  page.locator(`[data-testid="import-candidate"][data-candidate="${name}"]`);

test.describe('Propose a model from the requirements (#587)', () => {

  test('with AI off, Propose a model says why', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/model`);
    await page.getByTestId('model-propose').click();
    await expect(page.getByTestId('model-propose-message')).toContainText("a model can't be proposed");
    await expect(page).toHaveURL(new RegExp(`/projects/${enc}/model$`));
    await page.close();
  });

  test('review a proposal: reasons, keys and inventions; reject one, apply the rest', async ({ adminContext, request }) => {
    const sessionId = await createImportFixture(request, PROJECT_NAME, 'MODEL');
    const page = await adminContext.newPage();

    await page.goto(`/projects/${enc}/imports`);
    const row = page.getByTestId('import-session-row').filter({ hasText: 'C4 model' });
    await expect(row.getByTestId('import-session-model')).toBeVisible();
    await row.getByTestId('import-session-link').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${enc}/imports/${sessionId}$`));
    await expect(page.getByTestId('import-origin')).toContainText('Proposed from the requirements');
    await expect(page.getByTestId('import-candidate')).toHaveCount(6);

    const web = page.getByTestId('import-inspector');
    await candidate(page, 'Web application').click();
    await expect(web.getByTestId('import-candidate-element')).toContainText(`Container in ${PROJECT_NAME}, Angular`);
    await expect(web.getByTestId('import-candidate-reason')).toContainText('through screens');
    await expect(web.getByTestId('import-candidate-sources')).toContainText(/UC-[0-9A-Z]{6}/);
    await expect(web.getByTestId('import-candidate-invented')).toContainText('Invented: technology');
    const uses = page.getByTestId('import-inspector');
    await candidate(page, 'Clerk → Web application').click();
    await expect(uses.getByTestId('import-candidate-relationship')).toContainText('Clerk → Web application, over HTTPS');
    await expect(uses).toContainText('Realizes: Check out');
    await expect(uses.getByTestId('import-candidate-invented')).toHaveCount(0);

    await page.getByTestId('import-accept-all-SolutionElement').click();
    await page.getByTestId('import-accept-all-ModelRelationship').click();
    await expect(page.getByTestId('import-apply-preview')).toContainText('6 new items included');
    await candidate(page, 'Email').click();
    await page.getByTestId('import-candidate-reject').click();
    await expect(page.getByTestId('import-apply-preview')).toContainText('5 new items included');
    await expect(page.getByTestId('import-apply-hint')).toContainText('Applying closes this proposal');

    await page.getByTestId('import-apply').click();
    await expect(page.getByTestId('import-result')).toContainText('5 added');

    await page.goto(`/projects/${enc}/model`);
    const names = page.getByTestId('model-tree-name');
    await expect(names).toHaveText([PROJECT_NAME, 'Database', 'Web application']);
    await page.getByTestId('model-tab-relationships').click();
    await expect(page.getByTestId('model-relationship-row')).toHaveCount(2);
    await expect(page.getByTestId('model-relationship-row').filter({ hasText: 'Clerk → Web application' })).toBeVisible();

    // The reason outlives the proposal: a note on what was created.
    await page.getByTestId('model-tab-elements').click();
    await names.filter({ hasText: 'Web application' }).click();
    await expect(page.getByTestId('model-inspector-name')).toHaveText('Web application');
    await page.getByTestId('model-inspector-edit').click();
    await expect(page.getByText('Proposed from the requirements (C4 model).')).toBeVisible();
    await page.close();
  });
});
