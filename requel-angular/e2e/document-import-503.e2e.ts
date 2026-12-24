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

// #503: the e2e server runs with AI off, so the import page says so and offers no form. A ready
// import from the dev fixture is reviewed: one goal edited, the term excluded, the rest included
// group by group, then applied, and the entities are in the project. #619: a second one is applied in two
// parts, and what is left is found again from the overview.

const PROJECT_NAME = `e2e-import-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Document import #503 e2e project');
});

test.afterAll(async ({ request }) => {
  for (const name of await listProjectNames(request)) {
    if (name.startsWith(PROJECT_NAME)) {
      await deleteProject(request, name);
    }
  }
});

// A candidate by its extracted name: hasText would also match the use case that names a goal it serves.
const candidate = (page: Page, name: string) =>
  page.locator(`[data-testid="import-candidate"][data-candidate="${name}"]`);

/** Select a candidate in the list, then Include or Exclude it, and wait for the server to have saved it. */
async function decide(page: Page, name: string, what: 'accept' | 'reject'): Promise<void> {
  await candidate(page, name).click();
  await page.getByTestId(`import-candidate-${what}`).click();
  await expect(candidate(page, name).getByTestId('import-candidate-decision'))
    .toContainText(what === 'accept' ? 'Included' : 'Excluded');
}

test.describe('Document import (#503)', () => {

  test('with AI off the import page says so and offers no form', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}`);
    await page.getByTestId('workspace-import').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${enc}/imports$`));
    await expect(page.getByTestId('import-mode-document')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('import-unavailable')).toContainText('AI is off');
    await expect(page.getByTestId('import-start-form')).toHaveCount(0);
    await page.close();
  });

  test('review a ready import, edit one, reject one, apply', async ({ adminContext, request }) => {
    const sessionId = await createImportFixture(request, PROJECT_NAME);
    const page = await adminContext.newPage();

    // The import is listed; open its review.
    await page.goto(`/projects/${enc}/imports`);
    const row = page.getByTestId('import-session-row').filter({ hasText: 'Tool library' });
    await expect(row).toContainText('5 to review');
    await row.getByTestId('import-session-link').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${enc}/imports/${sessionId}$`));
    await expect(page.getByTestId('import-candidate')).toHaveCount(5);
    const inspector = page.getByTestId('import-inspector');
    await candidate(page, 'Borrow a tool').click();
    await expect(inspector.getByTestId('import-candidate-steps')).toContainText('Member picks a tool from the shelf');

    // Edit a goal's name, which includes it.
    const goal = candidate(page, 'Loans end on time');
    await goal.click();
    await expect(inspector.getByTestId('import-candidate-excerpt')).toContainText('Every tool must come back on time.');
    await page.getByTestId('import-candidate-edit').click();
    await page.getByTestId('import-edit-name').fill('Loans end on schedule');
    await page.getByTestId('import-edit-save').click();
    await expect(goal).toContainText('Loans end on schedule');
    await expect(goal.getByTestId('import-candidate-decision')).toContainText('Included');

    // Exclude the term; include the rest group by group.
    await decide(page, 'Loan', 'reject');
    await page.getByTestId('import-accept-all-Actor').click();
    await decide(page, 'Tools stay in good repair', 'accept');
    await page.getByTestId('import-accept-all-UseCase').click();

    // Decisions survive a reload.
    await expect(page.getByTestId('import-apply-preview')).toContainText('4 new items included');
    await page.reload();
    await expect(page.getByTestId('import-summary')).toContainText('0 to review · 5 total');
    await expect(page.getByTestId('import-apply-preview')).toContainText('4 new items included');
    await expect(candidate(page, 'Loan').getByTestId('import-candidate-decision')).toContainText('Excluded');

    // Apply: four created, and the page says so.
    await page.getByTestId('import-apply').click();
    await expect(page.getByTestId('import-result')).toContainText('4 added');
    await expect(page.getByTestId('import-continue')).toHaveCount(0); // nothing is left

    // The edited goal and the use case are in the project; the rejected term isn't.
    await page.goto(`/projects/${enc}/goals`);
    await expect(page.getByRole('row').filter({ hasText: 'Loans end on schedule' })).toBeVisible();
    await page.goto(`/projects/${enc}/use-cases`);
    await expect(page.getByRole('row').filter({ hasText: 'Borrow a tool' })).toBeVisible();
    await page.goto(`/projects/${enc}/terms`);
    await expect(page.getByRole('row').filter({ hasText: 'Loan' })).toHaveCount(0);

    await page.close();
  });

  test('#619: apply some, find the rest from the overview, and apply those without repeating any', async ({ adminContext, request }) => {
    const project = `${PROJECT_NAME}-subset`;
    await createProject(request, project, 'Apply an import in two parts #619');
    const sessionId = await createImportFixture(request, project);
    const page = await adminContext.newPage();
    await page.goto(`/projects/${project}/imports/${sessionId}`);
    await decide(page, 'Member', 'accept');
    await decide(page, 'Loans end on time', 'accept');
    await expect(page.getByTestId('import-apply-preview')).toContainText('2 new items included');

    // Included but not applied: leaving asks first.
    page.once('dialog', dialog => dialog.dismiss());
    await page.getByTestId('import-back').click();
    await expect(page).toHaveURL(new RegExp(`/imports/${sessionId}$`));

    await page.getByTestId('import-apply').click();
    await expect(page.getByTestId('import-result')).toContainText('2 added');
    await expect(page.getByTestId('import-remaining')).toContainText('3 candidates are left');
    await page.getByTestId('import-done').click();

    // The overview has the rest, and opens the same review.
    const row = page.getByTestId('workspace-import-row');
    await expect(row).toContainText('3 candidates pending');
    await page.getByTestId('workspace-import-row-link').click();
    await expect(page).toHaveURL(new RegExp(`/imports/${sessionId}$`));
    await expect(page.getByTestId('import-summary')).toContainText('3 to review · 5 total');
    await candidate(page, 'Member').click();
    await expect(page.getByTestId('import-candidate-outcome')).toContainText('Applied');
    await expect(page.getByTestId('import-candidate-accept')).toHaveCount(0);

    await decide(page, 'Tools stay in good repair', 'accept');
    await decide(page, 'Borrow a tool', 'accept');
    await decide(page, 'Loan', 'reject');
    await page.getByTestId('import-apply').click();
    await expect(page.getByTestId('import-result')).toContainText('2 added');
    await expect(page.getByTestId('import-continue')).toHaveCount(0);

    await page.goto(`/projects/${project}/goals`);
    await expect(page.getByRole('row').filter({ hasText: 'Loans end on time' })).toHaveCount(1);
    await page.goto(`/projects/${project}/imports`);
    await expect(page.getByTestId('import-none')).toBeVisible();
    await page.close();
  });
});
