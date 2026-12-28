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
  createProject, deleteProject, createGoal, createStory, createReport, createNonUserStakeholder, exportProjectXml,
  importProjectXml, itemKey,
} from './fixtures/api-helper';

// #542: a goal shows its key under the title, the goal list has a Key column, and searching
// for the key (in any case) finds the goal first and opens it.
// #648: the key is the item's address. Pages open by it, links use it, an address by id changes to
// it, and the same link opens the item in an imported copy of the project.

const PROJECT_NAME = `e2e-keys-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Entity keys #542 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Entity keys (#542)', () => {

  test('a goal shows its key, lists it, and is found by it', async ({ adminContext, request }) => {
    const goalName = `e2e-keyed-${Date.now()}`;
    const goal = await createGoal(request, PROJECT_NAME, goalName, 'Cite me by key.');
    const page = await adminContext.newPage();

    // The editor shows the key under the title, with a copy button named for it.
    await page.goto(`/projects/${enc}/goals/${goal.id}`);
    const keyValue = page.getByTestId('goal-editor-key-value');
    await expect(keyValue).toHaveText(/^GO-[0-9A-HJKMNP-TV-Z]{6}$/);
    const key = (await keyValue.textContent())!.trim();
    await expect(page.getByTestId('goal-editor-key-copy').locator('button'))
      .toHaveAttribute('aria-label', `Copy key ${key}`);

    // The goal list shows it in the Key column.
    await page.goto(`/projects/${enc}/goals`);
    await expect(page.getByRole('row').filter({ hasText: goalName })).toContainText(key);

    // Searching for the key, typed in lower case, puts the goal first; opening it lands on the goal.
    await page.goto(`/projects/${enc}`);
    const box = page.locator('.ws-header').getByTestId('project-search-input');
    await box.fill(key.toLowerCase());
    await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${enc}/search`) && r.status() === 200),
      box.press('Enter'),
    ]);
    const first = page.getByTestId('search-result').first();
    await expect(first.getByTestId('search-result-key')).toHaveText(key);
    await expect(first.getByTestId('search-result-key').locator('mark')).toHaveText(key);
    await first.getByTestId('search-result-link').click();
    await page.waitForURL(new RegExp(`/projects/${enc}/goals/${key}$`));
    await expect(page.getByTestId('goal-editor-key-value')).toHaveText(key);

    await page.close();
  });

  test('a goal, a stakeholder and a document open by key, and show it (#648)', async ({ adminContext, request }) => {
    const ts = Date.now();
    const goal = await createGoal(request, PROJECT_NAME, `e2e-by-key-${ts}`, 'Open me by key.');
    const stakeholder = await createNonUserStakeholder(request, PROJECT_NAME, `Auditors ${ts}`);
    const report = await createReport(request, PROJECT_NAME, `Summary ${ts}`, '<x/>');
    const page = await adminContext.newPage();
    for (const [path, id, testid, title] of [
      ['goals', goal.id, 'goal-editor', goal.name],
      ['stakeholders', stakeholder.id, 'stakeholder-editor', `Auditors ${ts}`],
      ['reports', report.id, 'report-editor', report.name],
    ] as const) {
      const key = await itemKey(request, PROJECT_NAME, path, id);
      await page.goto(`/projects/${enc}/${path}/${key}`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await expect(page.getByTestId(`${testid}-key-value`)).toHaveText(key);

      // The list's link is the same address.
      await page.goto(`/projects/${enc}/${path}`);
      await page.getByRole('link', { name: title, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/projects/${enc}/${path}/${key}$`));
      await expect(page.getByTestId(`${testid}-key-value`)).toHaveText(key);
    }
    await page.close();
  });

  test('an address by id or by a key of another type goes to the item, adding no history (#648)', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(404, '/goals/GO-ZZZZZZ');
    const ts = Date.now();
    const goal = await createGoal(request, PROJECT_NAME, `e2e-by-id-${ts}`, 'Open me by id.');
    const story = await createStory(request, PROJECT_NAME, `e2e-story-${ts}`);
    const goalKey = await itemKey(request, PROJECT_NAME, 'goals', goal.id);
    const storyKey = await itemKey(request, PROJECT_NAME, 'stories', story.id);
    const page = await adminContext.newPage();

    await page.goto(`/projects/${enc}/goals`);
    await page.goto(`/projects/${enc}/goals/${goal.id}`);
    await expect(page).toHaveURL(new RegExp(`/goals/${goalKey}$`));
    await expect(page.getByTestId('goal-name')).toHaveValue(goal.name);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/projects/${enc}/goals$`));

    await page.goto(`/projects/${enc}/goals/${storyKey}`);
    await expect(page).toHaveURL(new RegExp(`/stories/${storyKey}$`));
    await expect(page.getByTestId('story-name')).toHaveValue(story.name);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/projects/${enc}/goals$`));

    // A key in lower case works, and nothing by that key is the not-found page.
    await page.goto(`/projects/${enc}/goals/${goalKey.toLowerCase()}`);
    await expect(page).toHaveURL(new RegExp(`/goals/${goalKey}$`));
    await page.goto(`/projects/${enc}/goals/GO-ZZZZZZ`);
    await expect(page.getByTestId('goal-editor-not-found')).toBeVisible();
    await page.close();
  });

  test('the same key link opens the item in an imported copy (#648)', async ({ adminContext, request }) => {
    const ts = Date.now();
    const goal = await createGoal(request, PROJECT_NAME, `e2e-moves-${ts}`, 'Keep my link.');
    const key = await itemKey(request, PROJECT_NAME, 'goals', goal.id);
    const copy = `${PROJECT_NAME}-copy-${ts}`;
    await importProjectXml(request, await exportProjectXml(request, PROJECT_NAME), copy);
    try {
      const page = await adminContext.newPage();
      await page.goto(`/projects/${encodeURIComponent(copy)}/goals/${key}`);
      await expect(page.getByTestId('goal-name')).toHaveValue(goal.name);
      await expect(page).toHaveURL(new RegExp(`/goals/${key}$`));
      await page.close();
    } finally {
      await deleteProject(request, copy);
    }
  });
});
