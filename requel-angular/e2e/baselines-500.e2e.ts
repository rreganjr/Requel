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
import {
  addUserStakeholder, createBaseline, createProject, deleteProject, createGoal, updateGoal, listProjectNames,
} from './fixtures/api-helper';

// #500: take a baseline in the UI, change a goal, compare the baseline with now and see the words
// removed and added, restore the baseline as a new project, then delete the baseline. #635: the
// history by month, comparing two baselines, and coming back to the history as it was.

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
    await expect(page.getByRole('heading', { level: 1, name: 'Baseline history' })).toBeVisible();
    await expect(page.getByTestId('baseline-empty')).toBeVisible();

    // Take a named baseline with the keyboard alone; a blank name is refused.
    await page.getByTestId('baseline-take').getByRole('button').focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Take baseline' });
    await dialog.getByLabel('Baseline name').focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toContainText('Enter a name for the baseline.');
    await page.keyboard.type('Before the change');
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('baseline-saved')).toContainText('Took the baseline Before the change');
    await expect(page.getByTestId('baseline-group')).toHaveCount(1);
    const row = page.getByTestId('baseline-row').filter({ hasText: 'Before the change' });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Manual');
    await expect(row.getByTestId('baseline-new')).toBeVisible();

    // Change the goal, then compare the baseline with now.
    await updateGoal(request, goal, goalName, 'Ship within five days.');
    await row.getByRole('link', { name: 'Compare with current' }).click();
    await expect(page).toHaveURL(/\/baselines\/compare\?from=\d+&to=now$/);
    const change = page.getByTestId('compare-change').filter({ hasText: goalName });
    await expect(change).toHaveAttribute('data-change', 'CHANGED');
    await expect(change.getByTestId('diff-removed')).toContainText('ten');
    await expect(change.getByTestId('diff-added')).toContainText('five');

    // Restore it as a new project; the new project opens, with the goal as it was.
    await page.getByTestId('compare-back').click();
    await row.getByTestId('data-table-row-actions').click();
    await page.getByRole('menuitem', { name: 'Restore as a new project' }).click();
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
    await row.getByTestId('baseline-compare-current').click();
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
  test('export the history and import it into another project', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/ImportBaselineHistory');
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
    await moved.getByTestId('baseline-compare-current').click();
    await expect(page.getByTestId('baseline-row')).toHaveCount(0);
    await expect(page).toHaveURL(/\/baselines\/compare\?from=\d+&to=now$/);
    await page.close();
  });

  // #635: From and To in the order chosen, whatever the list is filtered to, and Back to the same page.
  test('compare two baselines and come back to the history as it was', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(404, '/baselines/diff');
    const project = `${PROJECT_NAME}-history`;
    await createProject(request, project, 'Baseline history #635 e2e project');
    const goal = await createGoal(request, project, 'Response time', 'Answer within ten days.');
    const first = await createBaseline(request, project, 'First review');
    await updateGoal(request, goal, 'Response time', 'Answer within five days.');
    const second = await createBaseline(request, project, 'Second review');
    const history = `/projects/${encodeURIComponent(project)}/baselines`;
    const page = await adminContext.newPage();
    await page.goto(history);
    await expect(page.getByTestId('baseline-row')).toHaveText([/Second review/, /First review/]);

    await page.getByTestId('baseline-compare').click();
    const compare = page.getByTestId('baseline-compare-submit').getByRole('button');
    await expect(compare).toBeDisabled();
    // From the newer to the older: the order is the user's, and the keyboard can choose.
    await page.getByRole('combobox', { name: 'From' }).click();
    await page.getByRole('option', { name: 'Second review' }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0); // closed, or its options count too
    await page.getByRole('combobox', { name: 'To' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option', { name: 'First review' })).toBeVisible();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('baseline-row').first().getByTestId('baseline-from-tag')).toBeVisible();
    await expect(page.getByTestId('baseline-row').last().getByTestId('baseline-to-tag')).toBeVisible();
    await page.getByTestId('data-table-search').fill('second');
    await expect(page.getByTestId('baseline-row')).toHaveCount(1);
    await expect(page.getByTestId('baseline-count')).toHaveText('1 of 2 baselines');

    await compare.click();
    await expect(page).toHaveURL(new RegExp(`/baselines/compare\\?from=${second}&to=${first}$`));
    await expect(page.getByTestId('compare-sides')).toContainText(/From Second review .* to First review/);
    await expect(page.getByTestId('diff-removed')).toContainText('five');
    await expect(page.getByTestId('diff-added')).toContainText('ten');

    // Back keeps the filter and the two choices, and so does the link on the page.
    const asItWas = async () => {
      await expect(page.getByTestId('data-table-search')).toHaveValue('second');
      await expect(page.getByTestId('baseline-compare-from')).toContainText('Second review');
      await expect(page.getByTestId('baseline-compare-to')).toContainText('First review');
    };
    await page.goBack();
    await asItWas();
    await compare.click();
    await page.getByTestId('compare-back').click();
    await asItWas();

    // One of the two is gone by the time the link is opened: the other stays chosen.
    await page.goto(`${history}/compare?from=${second + 100000}&to=${first}`);
    await expect(page.getByTestId('compare-gone')).toBeVisible();
    await page.getByTestId('compare-choose').click();
    await expect(page.getByTestId('baseline-compare-note')).toContainText('The From baseline');
    await expect(page.getByTestId('baseline-compare-to')).toContainText('First review');

    // A new baseline that the filter hides is said to be hidden.
    await page.goto(`${history}?show=unnamed`);
    await expect(page.getByTestId('baseline-no-match')).toBeVisible();
    await page.getByTestId('baseline-take').click();
    await page.getByTestId('baseline-name').fill('Third review');
    await page.getByTestId('baseline-dialog-submit').click();
    await expect(page.getByTestId('baseline-saved-hidden')).toBeVisible();
    await page.getByTestId('baseline-show-all').click();
    await expect(page.getByTestId('baseline-row').first().getByTestId('baseline-new')).toBeVisible();
    await page.close();
  });

  test('a project member without Project[Edit] compares and downloads', async ({ projectContext, request }) => {
    const project = `${PROJECT_NAME}-reader`;
    await createProject(request, project, 'Baseline history #635 e2e project');
    await addUserStakeholder(request, project, 'project', ['com.rreganjr.requel.project.Goal[Edit]']);
    await createBaseline(request, project, 'Signed off');
    const page = await projectContext.newPage();
    await page.goto(`/projects/${encodeURIComponent(project)}/baselines`);
    const row = page.getByTestId('baseline-row').filter({ hasText: 'Signed off' });
    await expect(row).toHaveCount(1);
    await expect(page.getByTestId('baseline-export')).toBeVisible();
    await expect(page.getByTestId('baseline-take')).toHaveCount(0);
    await expect(page.getByTestId('baseline-import')).toHaveCount(0);
    await row.getByTestId('data-table-row-actions').click();
    for (const name of ['Rename', 'Delete', 'Restore over this project']) {
      await expect(page.getByRole('menuitem', { name })).toHaveCount(0);
    }
    const download = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Download XML' }).click();
    expect((await download).suggestedFilename()).toContain('Signed_off.xml');
    await row.getByTestId('baseline-compare-current').click();
    await expect(page.getByTestId('compare-no-changes')).toBeVisible();
    await page.close();
  });

  // The month is the one in the reader's time zone, as the row's own time is. Dates can't be chosen when
  // a baseline is taken, so the list is made up here.
  test('months follow the reader\'s time zone, and the page fits a phone', async ({ browser, adminContext }) => {
    const baseline = (id: number, name: string | null, createdAt: string) => ({ id, name, trigger: name ? 'MANUAL' : 'DAILY',
      createdBy: name ? 'Ana Reyes' : null, createdAt, contentFingerprint: null, sizeBytes: 1 });
    const list = [baseline(3, 'New year', '2027-01-01T06:30:00Z'), baseline(2, null, '2027-01-01T03:30:00Z'),
      baseline(1, 'A name of a baseline that is far too long to fit on one line of a phone', '2026-12-09T16:00:00Z')];
    const storageState = await adminContext.storageState();
    for (const [timezoneId, december] of [['America/New_York', 2], ['UTC', 1]] as const) {
      const context = await browser.newContext({ storageState, timezoneId, viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      await page.route(`**/api/projects/${enc}/baselines`, route => route.fulfill({ json: list }));
      await page.goto(`/projects/${enc}/baselines?compare=two`);
      await expect(page.getByTestId('baseline-row')).toHaveCount(3);
      await expect(page.getByTestId('baseline-group')).toHaveText(['January 2027', 'December 2026']);
      const underDecember = page.getByTestId('baseline-group').last().locator('xpath=following-sibling::tr');
      await expect(underDecember).toHaveCount(december);
      // Who took it moves under the name, and nothing is wider than the screen.
      await expect(page.getByRole('columnheader', { name: 'Taken by' })).toBeHidden();
      await expect(page.getByTestId('baseline-row').first()).toContainText('Manual, Ana Reyes');
      await expect(page.getByRole('link', { name: /^Compare with current: New year/ })).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(await page.locator('.p-datatable-table-container').evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
      await context.close();
    }
  });
});
