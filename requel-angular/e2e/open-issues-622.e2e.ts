import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  addArgument, addIssue, addPosition, addUserStakeholder, createGoal, createProject, createStory, createUseCase, deleteGoal, deleteProject,
} from './fixtures/api-helper';

// #622: an issue opens under its row on Open issues, to read its positions and arguments, while the
// ticked rows, the filters and the paging go on as they were. `scope` and `issue` in the URL link to it.

const PROJECT_NAME = `e2e-issue-discussion-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const URL_ = `/projects/${enc}/open-issues`;
const REQUIRED = 'Define who qualifies for a fare waiver';
let waiverId = 0;
let lastId = 0;
let projectId = 0;

test.beforeAll(async ({ request }) => {
  projectId = (await createProject(request, PROJECT_NAME, 'Open issues #622 e2e project')).id;
  // Someone who can see the project but not change it.
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
  const goal = await createGoal(request, PROJECT_NAME, 'Keep fares accessible');
  const useCase = await createUseCase(request, PROJECT_NAME, 'Tap a fare card');
  waiverId = (await addIssue(request, PROJECT_NAME, 'Goal', goal.id, REQUIRED, true, 'HIGH')).id;
  const before = await addPosition(request, PROJECT_NAME, waiverId, 'Verify eligibility before issuing a fare card');
  await addArgument(request, PROJECT_NAME, before.id, 'Riders can tap without waiting.', 'For');
  const first = await addPosition(request, PROJECT_NAME, waiverId, 'Verify eligibility on the first tap');
  await addArgument(request, PROJECT_NAME, first.id, 'A reader can be offline.', 'Against');
  await addIssue(request, PROJECT_NAME, 'Project', projectId, 'Who owns the fare rules?', true, 'HIGH');
  // Two pages, with the lowest on the second.
  for (let i = 1; i <= 26; i++) {
    const id = (await addIssue(request, PROJECT_NAME, 'UseCase', useCase.id, `Spelling finding ${String(i).padStart(2, '0')}`, false, 'LOW')).id;
    lastId = id;
  }
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

const row = (page: Page, text: string) => page.locator('tr.dt-row').filter({ hasText: text });
const toggle = (page: Page, text: string) => row(page, text).getByTestId('open-issue-toggle');
const panel = (page: Page) => page.getByTestId('issue-discussion');

test.describe('Open issues, an issue opened in place (#622)', () => {

  test('reads a discussion while two other issues stay ticked, and comes back to it from the item', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(URL_);
    await page.getByRole('checkbox', { name: 'Select issue: Spelling finding 01' }).click();
    await page.getByRole('checkbox', { name: 'Select issue: Spelling finding 02' }).click();
    await expect(page.getByTestId('bulk-count')).toHaveText('2 selected');

    await toggle(page, REQUIRED).click();
    await expect(panel(page).getByTestId('issue-discussion-position')).toHaveCount(2);
    await expect(panel(page).getByTestId('issue-discussion-argument').first()).toContainText('For');
    await expect(panel(page).getByTestId('issue-discussion-argument').last()).toContainText('Against');
    await expect(page.getByTestId('bulk-count')).toHaveText('2 selected');
    await expect(row(page, REQUIRED).getByRole('checkbox')).not.toBeChecked();
    await expect(page).toHaveURL(new RegExp(`issue=${waiverId}$`));

    // One at a time.
    await toggle(page, 'Who owns the fare rules?').click();
    await expect(page.getByTestId('issue-discussion-empty')).toBeVisible();
    await expect(panel(page)).toHaveCount(1);
    await expect(page.getByTestId('issue-discussion-item-link')).toHaveAttribute('href', new RegExp(`/projects/${enc}\\?.*#annotations$|/projects/${enc}#annotations$`));
    await toggle(page, 'Who owns the fare rules?').click();
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByTestId('bulk-count')).toHaveText('2 selected');

    await toggle(page, REQUIRED).click();
    await panel(page).getByTestId('issue-discussion-item-link').click();
    await page.waitForURL(/\/goals\/GO-/);
    await expect(page.getByTestId('annotation-issue').filter({ hasText: REQUIRED })).toBeVisible();
    await page.goBack();
    await expect(panel(page).getByTestId('issue-discussion-position')).toHaveCount(2);
    await page.close();
  });

  test('a link opens an issue on its page, clearing the filter that hides it', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`${URL_}?scope=required&issue=${lastId}`);
    await expect(toggle(page, 'Spelling finding 26')).toHaveAttribute('aria-expanded', 'true');
    await expect(panel(page)).toBeInViewport();
    await expect(page).toHaveURL(new RegExp(`issue=${lastId}`));
    await expect(page).toHaveURL(/page=2/);
    expect(page.url()).not.toContain('scope');

    // Then a filter that hides it closes it, and stays.
    await page.getByTestId('open-issues-scope-required').click();
    await expect(panel(page)).toHaveCount(0);
    await expect(page.locator('tr.dt-row')).toHaveCount(2);
    await expect(page).toHaveURL(/open-issues\?scope=required$/);
    await page.reload();
    await expect(page.locator('tr.dt-row')).toHaveCount(2);
    await expect(page.getByTestId('open-issues-total')).toHaveText('28 open');

    await page.goto(`${URL_}?issue=999999`);
    await expect(page.getByTestId('open-issues-notice')).toHaveText('That issue is no longer open.');
    await page.close();
  });

  test('works with the keyboard in a narrow window', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(URL_);
    const button = toggle(page, REQUIRED);
    await expect(button).toBeInViewport({ ratio: 1 });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(panel(page).getByTestId('issue-discussion-position').first()).toBeVisible();
    await expect(button).toBeFocused();
    // The discussion is as wide as what shows of the table, not as wide as its columns.
    const box = (await panel(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('issue-discussion-item-link')).toBeFocused();
    await button.focus();
    await page.keyboard.press('Space');
    await expect(panel(page)).toHaveCount(0);
    await expect(button).toBeFocused();
    await page.close();
  });

  test('a discussion that fails to load is tried again, while the table still filters', async ({ adminContext, apiErrors }) => {
    apiErrors.expect(500, '/api/annotations');
    const page = await adminContext.newPage();
    let fail = true;
    await page.route('**/api/annotations?**', route => fail ? route.fulfill({ status: 500, body: '{}' }) : route.continue());
    await page.goto(URL_);
    await toggle(page, REQUIRED).click();
    await expect(page.getByTestId('issue-discussion-error')).toBeVisible();
    await page.getByTestId('data-table-search').fill('waiver');
    await expect(page.locator('tr.dt-row')).toHaveCount(1);
    await expect(page.getByTestId('issue-discussion-error')).toBeVisible();
    fail = false;
    await page.getByTestId('issue-discussion-error').getByRole('button', { name: 'Retry' }).click();
    await expect(panel(page).getByTestId('issue-discussion-position')).toHaveCount(2);
    await page.close();
  });

  test('an issue that went away since the list was read is said to be gone', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(404, '/api/annotations');
    const goal = await createGoal(request, PROJECT_NAME, 'Short lived');
    await addIssue(request, PROJECT_NAME, 'Goal', goal.id, 'Is this needed?', false, 'HIGH');
    const page = await adminContext.newPage();
    await page.goto(URL_);
    await expect(row(page, 'Is this needed?')).toBeVisible();
    await deleteGoal(request, goal);
    await toggle(page, 'Is this needed?').click();
    await expect(page.getByTestId('open-issues-notice')).toHaveText('“Is this needed?” is no longer open.');
    await expect(row(page, 'Is this needed?')).toHaveCount(0);
    await expect(page.getByTestId('data-table-search')).toBeFocused();
    await page.close();
  });

  test('a bulk action asks, reports each issue, and closes or refreshes the open one', async ({ adminContext, request }) => {
    const story = await createStory(request, PROJECT_NAME, 'Show a receipt');
    await addIssue(request, PROJECT_NAME, 'Story', story.id, 'Which receipt?', true, 'MEDIUM');
    const page = await adminContext.newPage();
    await page.goto(`${URL_}?scope=required`);
    await page.getByRole('checkbox', { name: 'Select issue: Which receipt?' }).click();
    await toggle(page, 'Which receipt?').click();
    await expect(page.getByTestId('issue-discussion-empty')).toBeVisible();

    const dialog = page.getByRole('alertdialog');
    await page.getByTestId('bulk-apply-fix').click();
    await expect(dialog).toContainText('Apply suggested fix: 1 issue?');
    await dialog.getByRole('button', { name: 'Apply suggested fix' }).click();
    await expect(page.getByTestId('bulk-summary-counts')).toContainText('0 done, 1 skipped');
    // Still open and required, so its discussion is still there.
    await expect(page.getByTestId('issue-discussion-empty')).toBeVisible();
    await expect(page.getByTestId('data-table-search')).toBeFocused();

    await page.getByRole('checkbox', { name: 'Select issue: Which receipt?' }).click();
    await page.getByTestId('bulk-more').click();
    await page.getByRole('menuitem', { name: 'Mark advisory' }).click();
    await dialog.getByRole('button', { name: 'Mark advisory' }).click();
    await expect(page.getByTestId('bulk-summary-counts')).toContainText('1 done');
    await expect(row(page, 'Which receipt?')).toHaveCount(0);
    await expect(panel(page)).toHaveCount(0);
    await expect(page.getByTestId('open-issues-required-count')).toContainText('2');
    await page.close();
  });

  test('someone who cannot change the project reads the discussion, and a bulk action is refused', async ({ projectContext, apiErrors }) => {
    apiErrors.expect(403, '/api/commands/BulkResolveIssues');
    const page = await projectContext.newPage();
    await page.goto(URL_);
    await toggle(page, REQUIRED).click();
    await expect(panel(page).getByTestId('issue-discussion-position')).toHaveCount(2);
    await expect(panel(page).getByRole('button')).toHaveCount(0);
    await page.getByRole('checkbox', { name: 'Select issue: Spelling finding 01' }).click();
    await page.getByTestId('bulk-more').click();
    await page.getByRole('menuitem', { name: 'Ignore' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Ignore' }).click();
    await expect(page.getByTestId('bulk-error')).toContainText('Annotation[Edit]');
    await expect(row(page, 'Spelling finding 01')).toBeVisible();
    await page.close();
  });
});
