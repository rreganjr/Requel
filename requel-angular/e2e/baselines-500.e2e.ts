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
import { createProject, deleteProject, createGoal, updateGoal, listProjectNames } from './fixtures/api-helper';

// #500: take a baseline in the UI, change a goal, compare the baseline with now and see the words
// removed and added, restore the baseline as a new project, then delete the baseline.

const PROJECT_NAME = `e2e-baselines-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Baselines #500 e2e project');
});

test.afterAll(async ({ request }) => {
  for (const name of await listProjectNames(request)) {
    if (name.startsWith(PROJECT_NAME)) {
      await deleteProject(request, name);
    }
  }
});

test.describe('Baselines (#500)', () => {

  test('take, compare with now, restore as a new project, delete', async ({ adminContext, request }) => {
    const goalName = `e2e-baselined-${Date.now()}`;
    const goal = await createGoal(request, PROJECT_NAME, goalName, 'Ship within ten days.');
    const page = await adminContext.newPage();

    // The overview links to the page.
    await page.goto(`/projects/${enc}`);
    await page.getByTestId('workspace-baselines').click();
    await expect(page).toHaveURL(new RegExp(`/projects/${enc}/baselines$`));

    // Take a named baseline.
    await page.getByTestId('baseline-take').click();
    await page.getByTestId('baseline-name').fill('Before the change');
    await page.getByTestId('baseline-dialog-submit').click();
    const row = page.getByTestId('baseline-row').filter({ hasText: 'Before the change' });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Manual');

    // Change the goal, then compare the baseline with now.
    await updateGoal(request, goal, goalName, 'Ship within five days.');
    await row.getByTestId('data-table-row-actions').click();
    await page.getByRole('menuitem', { name: 'Compare with now' }).click();
    await expect(page).toHaveURL(/\/baselines\/compare\?from=\d+&to=now$/);
    const change = page.getByTestId('compare-change').filter({ hasText: goalName });
    await expect(change).toHaveAttribute('data-change', 'CHANGED');
    await expect(change.getByTestId('diff-removed')).toContainText('ten');
    await expect(change.getByTestId('diff-added')).toContainText('five');

    // Restore it as a new project; the new project opens, with the goal as it was.
    await page.getByTestId('compare-back').click();
    await row.getByTestId('data-table-row-actions').click();
    await page.getByRole('menuitem', { name: 'Restore as new project' }).click();
    await page.getByTestId('baseline-dialog-submit').click();
    const restoredName = `${PROJECT_NAME} (Before the change)`;
    await expect(page.getByTestId('project-workspace')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(restoredName);
    // Parentheses are encoded too: in a URL Angular reads "(...)" as a named outlet.
    const restoredPath = encodeURIComponent(restoredName).replace(/\(/g, '%28').replace(/\)/g, '%29');
    await page.goto(`/projects/${restoredPath}/goals`);
    await expect(page.getByRole('row').filter({ hasText: goalName })).toBeVisible();

    // Delete the baseline; the project itself is untouched.
    await page.goto(`/projects/${enc}/baselines`);
    await row.getByTestId('data-table-row-actions').click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByTestId('baseline-row')).toHaveCount(0);

    await page.close();
  });

  // #610: the project goes back to the baseline and keeps its name; the baseline taken first undoes it.
  test('restore over the project, then undo it', async ({ adminContext, request }) => {
    const kept = `e2e-restored-${Date.now()}`;
    const goal = await createGoal(request, PROJECT_NAME, kept, 'Answer within a day.');
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/baselines`);
    await page.getByTestId('baseline-take').click();
    await page.getByTestId('baseline-name').fill('Before the mistake');
    await page.getByTestId('baseline-dialog-submit').click();
    const row = page.getByTestId('baseline-row').filter({ hasText: 'Before the mistake' });
    await expect(row).toHaveCount(1);
    await updateGoal(request, goal, kept, 'Answer within a year.');
    const mistake = `e2e-mistake-${Date.now()}`;
    await createGoal(request, PROJECT_NAME, mistake, 'Added by mistake.');

    await row.getByTestId('data-table-row-actions').click();
    await page.getByRole('menuitem', { name: 'Restore over this project' }).click();
    const dialog = page.getByRole('dialog', { name: 'Restore over this project' });
    await expect(dialog).toContainText('Before the mistake');
    await dialog.getByLabel('Stakeholders and project access').check();
    await expect(dialog.getByTestId('restore-access')).toContainText("Nobody's access changes.");
    await dialog.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(page.getByTestId('baseline-restored')).toContainText('is restored to Before the mistake');
    await expect(dialog).toHaveCount(0);

    // Comparing the baseline with now finds nothing, though every item is a new row.
    await row.getByTestId('data-table-row-actions').click();
    await page.getByRole('menuitem', { name: 'Compare with now' }).click();
    await expect(page.getByTestId('compare-no-changes')).toBeVisible();
    await page.goto(`/projects/${enc}/goals`);
    await expect(page.getByRole('row').filter({ hasText: kept })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: mistake })).toHaveCount(0);

    // Undo it with the baseline the restore took.
    await page.goto(`/projects/${enc}/baselines`);
    const before = page.getByTestId('baseline-row').filter({ hasText: 'Before restore' }).first();
    await before.getByTestId('data-table-row-actions').click();
    await page.getByRole('menuitem', { name: 'Restore over this project' }).click();
    await page.getByTestId('restore-over-submit').click();
    await expect(page.getByTestId('baseline-restored')).toBeVisible();
    await page.goto(`/projects/${enc}/goals`);
    await expect(page.getByRole('row').filter({ hasText: mistake })).toBeVisible();
    await page.close();
  });

  // #649: the history out to a file, then into another project, which has to be confirmed.
  test('export the history and import it into another project', async ({ adminContext, request }) => {
    const other = `${PROJECT_NAME}-copy`;
    await createProject(request, other, 'Baselines #649 e2e project');
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/baselines`);
    await page.getByTestId('baseline-take').click();
    await page.getByTestId('baseline-name').fill('To be moved');
    await page.getByTestId('baseline-dialog-submit').click();
    await expect(page.getByTestId('baseline-row').filter({ hasText: 'To be moved' })).toHaveCount(1);
    const count = await page.getByTestId('baseline-row').count();

    const download = page.waitForEvent('download');
    await page.getByTestId('baseline-export').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe(`${PROJECT_NAME}-baselines.zip`);
    const archive = await file.path();

    // The project already has every one of them.
    await page.getByTestId('baseline-import-file').setInputFiles(archive);
    await expect(page.getByTestId('baseline-imported')).toContainText('already here');
    await expect(page.getByTestId('baseline-row')).toHaveCount(count);

    await page.goto(`/projects/${encodeURIComponent(other)}/baselines`);
    await page.getByTestId('baseline-import-file').setInputFiles(archive);
    const question = page.getByRole('alertdialog');
    await expect(question).toContainText(`the baseline history of "${PROJECT_NAME}"`);
    await expect(page.getByTestId('baseline-row')).toHaveCount(0);
    await question.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(page.getByTestId('baseline-imported')).toContainText(`Imported ${count} baseline`);
    await expect(page.getByTestId('baseline-row')).toHaveCount(count);

    // An imported one is marked, and compares like any other.
    const moved = page.getByTestId('baseline-row').filter({ hasText: 'To be moved' });
    await expect(moved.getByTestId('baseline-imported-tag')).toBeVisible();
    await moved.getByTestId('data-table-row-actions').click();
    await page.getByRole('menuitem', { name: 'Compare with now' }).click();
    await expect(page.getByTestId('baseline-row')).toHaveCount(0);
    await expect(page).toHaveURL(/\/baselines\/compare\?from=\d+&to=now$/);
    await page.close();
  });
});
