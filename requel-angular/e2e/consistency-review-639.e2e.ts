import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  addScenarioToUseCase, addUserStakeholder, createGoal, createGoalRelation, createProject, createScenario, createUseCase,
  deleteProject, itemKey, setPrimaryScenarioOnUseCase, setScenarioSteps,
} from './fixtures/api-helper';
import { GoalEditorPage } from './pages/GoalEditorPage';
import { UseCaseEditorPage } from './pages/UseCaseEditorPage';

// #639: the consistency review. It scans the wording here, since CI has no AI; what an AI run needs or
// answers is served to the page instead.
const PROJECT_NAME = `Consistency review-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const REVIEW = `/projects/${enc}/consistency-review`;
const FOURTEEN = 'Return a borrowed tool in 14 days';
const TWENTY_ONE = 'Return a borrowed tool in 21 days';
const ALONE = 'Keep the reading room quiet';
const OFFLINE = 'Record a tap offline';

let goalKey: string;
let useCaseId: number;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Consistency review #639 e2e project');
  // Someone who can see the project but not write its issues.
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
  const goal = await createGoal(request, PROJECT_NAME, FOURTEEN, 'Every borrowed tool is due back 14 days after checkout.');
  await createGoal(request, PROJECT_NAME, TWENTY_ONE, 'Every borrowed tool is due back 21 days after checkout.');
  await createGoal(request, PROJECT_NAME, ALONE, 'Visitors speak softly.');
  await createGoalRelation(request, PROJECT_NAME, FOURTEEN, TWENTY_ONE, 'Supports');
  goalKey = await itemKey(request, PROJECT_NAME, 'goals', goal.id);
  const primary = await createScenario(request, PROJECT_NAME, 'Tap at the reader');
  await setScenarioSteps(request, primary, ['taps the card', 'opens the gate']);
  const offline = await createScenario(request, PROJECT_NAME, OFFLINE, 'Alternative');
  await setScenarioSteps(request, offline, ['stores the tap']);
  const useCase = await createUseCase(request, PROJECT_NAME, 'Tap a fare card', 'A rider enters the station.', 'Rider');
  await setPrimaryScenarioOnUseCase(request, PROJECT_NAME, useCase.id, primary.id);
  await addScenarioToUseCase(request, PROJECT_NAME, useCase.id, offline.id);
  useCaseId = useCase.id;
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

const start = (page: Page) => page.getByTestId('review-start').locator('button');
const conflict = (page: Page) => page.getByTestId('review-issue').filter({ hasText: '14 days' }).filter({ hasText: '21 days' });

/** The scan that was just started has ended. */
async function completed(page: Page): Promise<void> {
  await expect(page.getByTestId('review-status')).toHaveText('Completed', { timeout: 30_000 });
}

/** What the server says of an AI run, for a page that shows one. */
async function answerAi(page: Page, run?: Record<string, unknown>): Promise<void> {
  await page.route('**/api/ai/corpus/availability?*', route => route.fulfill({ json: { available: true, reason: null } }));
  if (run) {
    await page.route('**/api/ai/corpus/runs/latest?*mode=ANALYSIS*', route => route.fulfill({ json: run }));
  }
}

test.describe('Consistency review (#639)', () => {
  // The first test scans the project; the later ones read that scan.
  // A scan can wait behind the checks that creating the items started.
  test.describe.configure({ mode: 'serial', timeout: 60_000 });

  test('the whole project by keyboard: what it covers, a scan, and its issue in Open issues', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}`);
    await page.getByTestId('workspace-tool-consistency').focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(`**${REVIEW}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Consistency review');
    await expect(page.getByTestId('review-method-scan')).toBeChecked();
    await expect(page.getByTestId('review-tab-setup')).toHaveAttribute('aria-current', 'page');

    // The items, found by name; closing it gives the focus back and changes nothing.
    const view = page.getByTestId('review-view-scope').locator('button');
    await view.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Items in scope' });
    await expect(dialog.getByTestId('scope-Goal-toggle')).toHaveAttribute('aria-expanded', 'true');
    await expect(dialog.getByRole('link', { name: ALONE })).toBeVisible();
    await expect(dialog.getByTestId('scope-Step-toggle')).toHaveAttribute('aria-expanded', 'false');
    await dialog.getByTestId('scope-search').fill('stores the tap');
    await expect(dialog.getByTestId('scope-Goal')).toHaveCount(0);
    await expect(dialog.getByTestId('scope-Step').getByRole('link')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(view).toBeFocused();

    await start(page).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(/tab=results.*run=|run=.*tab=results/);
    await completed(page);
    await expect(page.getByTestId('review-tab-results')).toBeFocused();
    await expect(conflict(page).getByTestId('review-issue-type')).toHaveText('Possible conflict');
    await expect(conflict(page).getByTestId('review-item')).toHaveCount(2);

    // A reload keeps to the run; the issue opens in Open issues, which is where it is resolved.
    const address = page.url();
    await page.reload();
    await expect(conflict(page)).toBeVisible();
    expect(page.url()).toBe(address);
    const id = await conflict(page).getAttribute('data-issue');
    await conflict(page).getByTestId('review-open-issue').click();
    await page.waitForURL(new RegExp(`/projects/${enc}/open-issues\\?issue=${id}$`));
    await expect(page.getByTestId('issue-discussion')).toBeVisible();
    await page.close();
  });

  test('one goal, from its Related goals tab and back to it; the project keeps its own results', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const editor = new GoalEditorPage(page);
    await page.goto(`/projects/${enc}/goals/${goalKey}`);
    await editor.openTab('related');
    await page.getByTestId('review-consistency').click();
    await expect(page.getByTestId('review-setup').getByRole('heading', { level: 2 })).toHaveText(FOURTEEN);
    // The goal, the one it supports, and nothing else.
    await expect(page.getByTestId('review-item-count')).toHaveText('2 items');
    await expect(page.getByTestId('scope-Goal').getByRole('link')).toHaveText([FOURTEEN, TWENTY_ONE]);
    await expect(page.getByTestId('review-view-scope')).toHaveCount(0);

    await page.getByTestId('review-tab-results').click();
    await expect(page.getByTestId('review-none')).toBeVisible();
    await page.getByTestId('review-tab-setup').click();
    await start(page).click();
    await completed(page);
    // The issue was there from the project's scan: both of them have it.
    await expect(conflict(page)).toBeVisible();

    await page.getByTestId('review-back').click();
    await page.waitForURL(new RegExp(`/goals/${goalKey}\\?tab=related$`));
    await expect(page.getByTestId('goal-editor-panel-related')).toBeVisible();
    await expect(page.getByTestId('review-consistency')).toBeFocused();

    await page.goto(`${REVIEW}?tab=results`);
    await expect(page.getByTestId('review-run').getByRole('heading', { level: 2 })).toHaveText('Whole project');
    await expect(conflict(page)).toBeVisible();
    await page.close();
  });

  test('one use case, and back to the scenario and view that were open', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const useCase = new UseCaseEditorPage(page);
    await page.goto(`/projects/${enc}/use-cases/${useCaseId}?view=diagram`);
    await useCase.selectScenario(OFFLINE);
    const before = new URL(page.url());
    await page.getByTestId('review-consistency').click();
    await expect(page.getByTestId('review-setup').getByRole('heading', { level: 2 })).toHaveText('Tap a fare card');
    await expect(page.getByTestId('scope-Actor').getByRole('heading')).toContainText('Primary actor');
    await expect(page.getByTestId('scope-Goal')).toHaveCount(0);
    await page.getByTestId('review-back').click();
    await page.waitForURL(url => url.pathname.includes('/use-cases/'));
    expect(new URL(page.url()).search).toBe(before.search);
    await expect(page.getByTestId('review-consistency')).toBeFocused();
    await page.close();
  });

  test('says why AI cannot run, and what to do when the project is too large for it', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(REVIEW);
    const ai = page.getByTestId('review-method-ai');
    await expect(ai).toBeDisabled();
    await expect(page.locator(`[id="${await ai.getAttribute('aria-describedby')}"]`)).not.toContainText('Checking');
    await expect(page.getByTestId('review-setup')).toContainText('AI review is off');

    const root = { entityType: 'Project', id: 1, name: PROJECT_NAME };
    await answerAi(page, { runId: 'too-large', set: 'PROJECT', root, mode: 'ANALYSIS', status: 'FAILED', createdAt: '2026-12-25T12:00:00Z',
      completedAt: '2026-12-25T12:00:01Z', summary: null, reason: 'Too much for one AI review.', partial: false, tooLarge: true, issuesFound: 0,
      openIssues: 0, issues: [] });
    await page.reload();
    await ai.check();
    await expect(page.getByTestId('review-ai-notice')).toContainText('to the configured AI provider');
    await expect(page.getByTestId('review-data-handling')).toHaveAttribute('href', `/projects/${enc}/assistants?tab=data-handling`);
    await expect(start(page)).toHaveText('Review with AI');
    await page.getByTestId('review-tab-results').click();
    await expect(page.getByTestId('review-reason')).toContainText('Too much for one AI review.');
    await expect(page.getByTestId('review-clean')).toHaveCount(0);
    await page.getByTestId('review-smaller').getByRole('link', { name: 'Goals' }).click();
    await page.waitForURL(`**/projects/${enc}/goals`);
    await page.close();
  });

  test('someone who cannot write issues reads the scope and the results, and is offered no run', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await page.goto(REVIEW);
    await expect(page.getByTestId('review-note')).toContainText('takes permission');
    await expect(page.getByTestId('review-start')).toHaveCount(0);
    await page.getByTestId('review-tab-results').click();
    await expect(conflict(page)).toBeVisible();
    await expect(page.getByTestId('review-again')).toHaveCount(0);
    await page.close();
  });

  test('an address with an item that is gone, or a way back that is not in the project', async ({ adminContext, apiErrors }) => {
    apiErrors.expect(404, '/api/ai/corpus/scope');
    const page = await adminContext.newPage();
    await page.goto(`${REVIEW}?root=GO-ZZZZZZ`);
    await expect(page.getByTestId('review-root-missing')).toContainText('Goal not found');
    await page.getByTestId('review-whole-project').click();
    await expect(page.getByTestId('review-setup').getByRole('heading', { level: 2 })).toHaveText('Whole project');

    await page.goto(`${REVIEW}?root=${goalKey}&from=${encodeURIComponent('https://example.com/projects/' + enc)}`);
    await expect(page.getByTestId('review-back')).toHaveAttribute('href', `/projects/${enc}/goals/${goalKey}`);
    await page.close();
  });

  test('fits a narrow window', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    await page.goto(REVIEW);
    await expect(start(page)).toBeVisible();
    expect(await fits()).toBe(true);
    await page.getByTestId('review-view-scope').locator('button').click();
    const box = (await page.getByRole('dialog', { name: 'Items in scope' }).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await page.getByTestId('review-scope-done').locator('button').click();
    await page.getByTestId('review-tab-results').click();
    await expect(conflict(page)).toBeVisible();
    expect(await fits()).toBe(true);
    await page.close();
  });
});
