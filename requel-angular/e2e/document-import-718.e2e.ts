/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2027 Ron Regan Jr. All Rights Reserved.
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
import {
  addStepsToUseCaseScenario, createGoal, createImportFixture, createProject, createUseCase, deleteProject,
  getScenarioStepCount,
} from './fixtures/api-helper';

// #718: an import updates a goal and a use case that were written in Requel. The review shows what each
// has now, the use case keeps its steps, and the next import of the document finds both unchanged.

const PROJECT_NAME = `e2e-import-718-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Document import #718 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

const candidate = (page: Page, name: string) =>
  page.locator(`[data-testid="import-candidate"][data-candidate="${name}"]`);

async function include(page: Page, name: string): Promise<void> {
  await candidate(page, name).click();
  await expect(page.getByTestId('import-inspector').getByRole('heading', { level: 2 })).toHaveText(name);
  await page.getByTestId('import-candidate-accept').click();
  await expect(candidate(page, name).getByTestId('import-candidate-decision')).toContainText('Included');
}

test('#718: an import updates items written in Requel, and a use case keeps its steps', async ({ adminContext, request }) => {
  await createGoal(request, PROJECT_NAME, 'Loans end on time', 'Written in Requel.');
  const useCase = await createUseCase(request, PROJECT_NAME, 'Borrow a tool', 'Written in Requel too.', 'Librarian');
  const scenarioId = await addStepsToUseCaseScenario(request, useCase, ['checks the card', 'hands the tool over', 'says goodbye']);
  const first = await createImportFixture(request, PROJECT_NAME);

  const page = await adminContext.newPage();
  await page.goto(`/projects/${enc}/imports/${first}`);
  await expect(candidate(page, 'Loans end on time')).toContainText('Updates existing');
  await include(page, 'Loans end on time');
  await include(page, 'Borrow a tool');
  const inspector = page.getByTestId('import-inspector');
  await expect(inspector.getByTestId('import-candidate-compare')).toContainText('Written in Requel too.');
  await expect(inspector.getByTestId('import-candidate-current-steps')).toContainText('hands the tool over');
  await expect(inspector.getByTestId('import-candidate-steps')).toContainText('Member picks a tool from the shelf');
  await expect(inspector.getByTestId('import-candidate-steps-note')).toContainText('keeps its current steps');
  await expect(inspector.getByTestId('import-candidate-actor')).toContainText('Member, instead of Librarian');

  await page.getByTestId('import-apply').click();
  await expect(page.getByTestId('import-result-counts')).toContainText('2 updated');
  await expect(page.getByTestId('import-result-message')).toContainText('It kept its own steps');
  expect(await getScenarioStepCount(request, PROJECT_NAME, scenarioId)).toBe(3);

  // The same document again: both came from it now, and nothing in it has changed.
  const second = await createImportFixture(request, PROJECT_NAME);
  await page.goto(`/projects/${enc}/imports/${second}`);
  for (const name of ['Loans end on time', 'Borrow a tool']) {
    await expect(candidate(page, name).getByTestId('import-candidate-decision')).toContainText('Unchanged');
  }
  await page.close();
});
