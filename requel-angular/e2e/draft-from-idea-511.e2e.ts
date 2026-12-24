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
import { createImportFixture, createProject, deleteProject, listProjectNames } from './fixtures/api-helper';

// #511: the e2e server runs with AI off, so the import page's idea mode says drafting is off and
// the New project wizard can't start from one (new-project-619). A ready draft from the dev fixture is
// reviewed: the inferred story and term are marked with their assumptions, the term is rejected,
// the rest applied, and the entities are in the project.

const PROJECT_NAME = `e2e-idea-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Draft from an idea #511 e2e project');
});

test.afterAll(async ({ request }) => {
  for (const name of await listProjectNames(request)) {
    if (name.startsWith(PROJECT_NAME)) {
      await deleteProject(request, name);
    }
  }
});

const candidate = (page: Page, name: string) =>
  page.locator(`[data-testid="import-candidate"][data-candidate="${name}"]`);

test.describe('Draft requirements from an idea (#511)', () => {

  test('with AI off the idea mode says so', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/imports?mode=idea`);
    await expect(page.getByTestId('import-mode-idea')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('import-unavailable')).toContainText('drafted from an idea');
    await expect(page.getByTestId('idea-start-form')).toHaveCount(0);

    // Back to a document: its own reason.
    await page.getByTestId('import-mode-document').click();
    await expect(page.getByTestId('import-unavailable')).toContainText("can't be imported");
    await expect(page.getByTestId('import-mode-document')).toHaveAttribute('aria-selected', 'true');

    // #619: the overview's own entry opens the idea tab.
    await page.goto(`/projects/${enc}`);
    await page.getByTestId('workspace-import-idea').click();
    await expect(page).toHaveURL(/\?mode=idea$/);
    await expect(page.getByTestId('import-mode-idea')).toHaveAttribute('aria-selected', 'true');
    await page.close();
  });

  test('review a draft: inferred ones show their assumption; reject one, apply the rest', async ({ adminContext, request }) => {
    const sessionId = await createImportFixture(request, PROJECT_NAME, 'PROPOSE');
    const page = await adminContext.newPage();

    // The draft is listed as an idea; open its review.
    await page.goto(`/projects/${enc}/imports`);
    const row = page.getByTestId('import-session-row').filter({ hasText: 'Tool library' });
    await expect(row.getByTestId('import-session-idea')).toBeVisible();
    await row.getByTestId('import-session-link').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${enc}/imports/${sessionId}$`));
    await expect(page.getByTestId('import-origin')).toContainText('Drafted from an idea');
    await expect(page.getByTestId('import-candidate')).toHaveCount(4);

    // Quoted candidates aren't marked; inferred ones are, with the assumption.
    const inspector = page.getByTestId('import-inspector');
    await candidate(page, 'Loans end on time').click();
    await expect(inspector).toContainText('bring them back on time');
    await expect(inspector.getByTestId('import-candidate-inferred')).toHaveCount(0);
    await candidate(page, 'Reserve a tool ahead').click();
    await expect(inspector.getByTestId('import-candidate-inferred')).toBeVisible();
    await expect(inspector.getByTestId('import-candidate-assumption')).toContainText('Members plan weekend projects');
    await page.getByTestId('import-filter-inferred').click();
    await expect(page.getByTestId('import-candidate')).toHaveCount(2);
    await page.getByTestId('import-filter-all').click();

    // Exclude the term; include the rest.
    await candidate(page, 'Loan').click();
    await page.getByTestId('import-candidate-reject').click();
    await page.getByTestId('import-accept-all-Actor').click();
    await page.getByTestId('import-accept-all-Goal').click();
    await page.getByTestId('import-accept-all-Story').click();
    await expect(page.getByTestId('import-summary')).toContainText('0 to review · 4 total');
    await expect(page.getByTestId('import-apply-preview')).toContainText('3 new items included');

    await page.getByTestId('import-apply').click();
    await expect(page.getByTestId('import-result')).toContainText('3 added');

    // The inferred story is in the project; the rejected term isn't.
    await page.goto(`/projects/${enc}/stories`);
    await expect(page.getByRole('row').filter({ hasText: 'Reserve a tool ahead' })).toBeVisible();
    await page.goto(`/projects/${enc}/terms`);
    await expect(page.getByRole('row').filter({ hasText: 'Loan' })).toHaveCount(0);

    await page.close();
  });
});
