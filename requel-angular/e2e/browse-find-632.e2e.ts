import { test, expect } from './fixtures/auth';
import { Page } from '@playwright/test';
import { createProject, deleteProject, createGoal, createStory } from './fixtures/api-helper';

// #632: one filter box on every project list, with the list's state in its URL; the project search
// from the top bar and from a filter that matches nothing, with a way back to the list.

const PROJECT_NAME = `e2e-browse-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const GOALS = `/projects/${enc}/goals`;
const FLOW_GOALS = 23;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Browse and find #632 e2e project');
  for (let i = 1; i <= FLOW_GOALS; i++) {
    await createGoal(request, PROJECT_NAME, `Fare rule ${i}`, `Riders pay by rule ${i}.`);
  }
  await createGoal(request, PROJECT_NAME, 'Open gates quickly', 'Gates open in half a second.');
  await createStory(request, PROJECT_NAME, 'Reader goes offline', 'Success', 'The reader keeps the tap.');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

const path = (page: Page) => page.evaluate(() => location.pathname + location.search);

test.describe('Browse and find (#632)', () => {

  test('a list keeps its filter, sort and page through an item, Back, a reload and a copied link',
    async ({ adminContext }) => {
      const page = await adminContext.newPage();
      await page.goto(GOALS);
      const count = page.getByTestId('goal-list-count');
      await expect(count).toHaveText(`${FLOW_GOALS + 1} goals`);
      await expect(page.getByRole('row')).toHaveCount(21); // 20 to a page, and the header

      await page.getByPlaceholder('Filter goals').fill('fare RULE');
      await expect(count).toHaveText(`${FLOW_GOALS} of ${FLOW_GOALS + 1} goals`);
      await page.getByRole('columnheader', { name: 'Goal' }).click();
      await expect(page.getByRole('row').nth(1)).toContainText('Fare rule 23');
      await page.locator('.p-paginator-next').click();
      await expect(page.getByRole('row')).toHaveCount(4);
      const state = `${GOALS}?q=fare%20RULE&sort=-name&page=2`;
      await expect.poll(() => path(page)).toBe(state);

      const item = page.getByRole('link', { name: 'Fare rule 2', exact: true });
      await item.click();
      await page.waitForURL(/\/goals\/GO-/);
      await page.getByTestId('goal-back').click();
      await expect.poll(() => path(page)).toBe(state);
      await expect(item).toBeFocused();

      await item.click();
      await page.waitForURL(/\/goals\/GO-/);
      await page.goBack();
      await expect.poll(() => path(page)).toBe(state);
      await expect(item).toBeFocused();

      await page.reload();
      await expect(item).toBeVisible();
      await expect(page.getByPlaceholder('Filter goals')).toHaveValue('fare RULE');

      const copy = await adminContext.newPage();
      await copy.goto(state);
      await expect(copy.getByRole('link', { name: 'Fare rule 2', exact: true })).toBeVisible();
      await copy.close();
      await page.close();
    });

  test('a filter that matches nothing hands its text to the project search, which links back',
    async ({ adminContext }) => {
      const page = await adminContext.newPage();
      await page.goto(`${GOALS}?sort=-name`);
      await page.getByPlaceholder('Filter goals').fill('offline');
      await expect(page.getByTestId('goal-list-no-match')).toContainText('No goals match “offline”');

      await page.getByTestId('list-search-project').click();
      await page.waitForURL(/\/search\?/);
      await expect(page.getByTestId('project-search-input')).toBeFocused();
      await expect(page.getByTestId('project-search-input')).toHaveValue('offline');
      // An assistant may have raised an issue with the word too, so only the stories are counted.
      await expect(page.getByTestId('search-summary')).toContainText(`in ${PROJECT_NAME}`);
      await page.getByTestId('search-filter-Story').click();
      await page.waitForURL(/type=Story/);
      await expect(page.getByTestId('search-summary')).toHaveText(`1 match in ${PROJECT_NAME}`);

      await page.getByTestId('search-result-link').click();
      await page.waitForURL(/\/stories\/ST-/);
      await page.goBack();
      await page.getByTestId('search-back').click();
      await expect.poll(() => path(page)).toBe(`${GOALS}?sort=-name&q=offline`);
      await expect(page.getByPlaceholder('Filter goals')).toBeFocused();

      await page.getByTestId('list-clear-filter').click();
      await expect(page.getByTestId('goal-list-count')).toHaveText(`${FLOW_GOALS + 1} goals`);
      await expect.poll(() => path(page)).toBe(`${GOALS}?sort=-name`);
      await page.close();
    });

  test('the top bar searches the project from any of its pages', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto('/');
    await expect(page.getByTestId('header-brand')).toBeVisible();
    await expect(page.getByTestId('header-search')).toHaveCount(0);

    await page.goto(`/projects/${enc}/stories`);
    await page.getByTestId('header-search').click();
    await page.waitForURL(/\/search\?from=/);
    await expect(page.getByTestId('project-search-input')).toBeFocused();
    await page.getByTestId('project-search-input').fill('gates');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('search-result').first()).toContainText('Open gates quickly');
    await expect(page.getByTestId('search-back')).toHaveText(/Back to Stories/);

    // Not a list of this project: nothing to go back to.
    for (const from of ['https://example.com/projects/x/goals', '//example.com', '/projects/other/goals', '/users']) {
      await page.goto(`/projects/${enc}/search?q=gates&from=${encodeURIComponent(from)}`);
      await expect(page.getByTestId('search-result').first()).toContainText('Open gates quickly');
      await expect(page.getByTestId('search-back')).toHaveCount(0);
    }
    await page.close();
  });
});
