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
import { createProject, deleteProject, createGoal } from './fixtures/api-helper';

// #542: a goal shows its key under the title, the goal list has a Key column, and searching
// for the key (in any case) finds the goal first and opens it.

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
    await expect(first.getByTestId('search-result-snippet')).toContainText('Key:');
    await first.getByTestId('search-result-link').click();
    await page.waitForURL(new RegExp(`/projects/${enc}/goals/${goal.id}$`));
    await expect(page.getByTestId('goal-editor-key-value')).toHaveText(key);

    await page.close();
  });
});
