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
import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures/auth';
import { createActor, createProject, createScenario, createStory, deleteProject, setScenarioSteps }
  from './fixtures/api-helper';
import { ReportListPage } from './pages/ReportEditorPage';
import { completeCreateWizard } from './pages/wizard';

// #578: a story's acceptance criteria are the scenarios that realize it. The story editor creates
// a scenario for the story (which opens linked) or adds one the project has; the Requirements
// (EARS) report reads each criterion's steps as WHEN / IF ... THEN THE SYSTEM SHALL.

const PROJECT_NAME = `e2e-story-criteria-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const STORY = 'Check out';
const DECLINED = 'Card declined';
let storyId = 0;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Story criteria #578 e2e project');
  await createActor(request, PROJECT_NAME, 'Shopper');
  storyId = (await createStory(request, PROJECT_NAME, STORY, 'Success',
    'As a shopper I want to pay so that my order ships.', 'Shopper')).id;
  const declined = await createScenario(request, PROJECT_NAME, DECLINED, 'Exception');
  await setScenarioSteps(request, declined, [
    { name: 'enters an expired card', actorRole: 'PRIMARY_ACTOR' },
    { name: 'shows the reason', actorRole: 'SYSTEM' },
  ]);
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Story acceptance criteria (#578)', () => {

  test('a scenario created for a story opens linked to it; another is added from the project', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/stories/${storyId}?tab=traceability`);
    await expect(page.getByTestId('story-scenarios-empty')).toBeVisible();

    // Create a scenario for this story: named for the story, linked once it is created.
    await page.getByTestId('story-create-scenario').locator('button').click();
    await expect(page).toHaveURL(/\/scenarios\/new\?story=\d+/);
    await expect(page.locator('#name')).toHaveValue(STORY);
    await page.locator('#name').fill('Pay for the order');
    const linked = page.waitForResponse(r => r.url().includes('/api/commands/AddScenarioToStory'));
    await completeCreateWizard(page, /\/api\/commands\/EditScenario/);
    expect((await linked).ok()).toBe(true);
    await expect(page).toHaveURL(/\/scenarios\/[A-Z]{2}-\w{6}$/);
    await page.getByTestId('scenario-editor-tab-used').click();
    await expect(page.getByTestId('scenario-referrer-row').filter({ hasText: STORY })).toContainText('Story');

    // Back on the story, it lists that scenario; add the project's Card declined after it.
    await page.goto(`/projects/${enc}/stories/${storyId}?tab=traceability`);
    await expect(page.getByTestId('story-scenario-row')).toHaveCount(1);
    await page.getByTestId('story-add-scenario').click();
    const dialog = page.getByRole('dialog', { name: 'Add a Scenario' });
    await dialog.getByTestId('entity-selector-search').fill(DECLINED);
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/AddScenarioToStory') && r.ok()),
      dialog.getByTestId('entity-selector-row').filter({ hasText: DECLINED }).first().click(),
    ]);
    await expect(page.getByTestId('story-scenario-row')).toContainText(['Pay for the order', DECLINED]);
    // Its order is the story's, and a scenario opens in its own editor.
    await expect(page.getByTestId('story-editor-count-traceability')).toHaveText('2');
    await page.getByTestId('story-scenario-link').nth(1).click();
    await expect(page.getByTestId('scenario-sequence')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(DECLINED);
    await page.goBack();
    await expect(page.getByTestId('story-scenario-row')).toContainText(['Pay for the order', DECLINED]);
    await page.close();
  });

  test('the Requirements (EARS) report gives the story its criteria in EARS', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const listPage = new ReportListPage(page);
    await listPage.goto(PROJECT_NAME);
    const [response, download] = await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${enc}/reports/`) && /\/run$/.test(r.url())),
      page.waitForEvent('download'),
      listPage.runFromList('Requirements (EARS)'),
    ]);
    expect(response.status()).toBe(200);
    expect(download.suggestedFilename()).toBe('Requirements__EARS_.md');
    const md = readFileSync(await download.path(), 'utf-8');
    expect(md).toMatch(new RegExp(`### ST-\\w+ ${STORY}\\n`));
    expect(md).toMatch(new RegExp(`From SC-\\w+ ${DECLINED}:\\n\\n\\d+\\. IF Shopper enters an expired card`
      + ' THEN THE SYSTEM SHALL show the reason\\.\\n'));
    await page.close();
  });

  test('removing a scenario from the story leaves the scenario', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/stories/${storyId}?tab=traceability`);
    const row = page.getByTestId('story-scenario-row').filter({ hasText: DECLINED });
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/RemoveScenarioFromStory') && r.ok()),
      row.getByTestId('story-remove-scenario').click(),
    ]);
    await expect(page.getByTestId('story-scenario-row')).toHaveCount(1);
    await expect(page.getByTestId('story-scenario-row')).toContainText('Pay for the order');
    await row.waitFor({ state: 'detached' });
    await page.goto(`/projects/${enc}/scenarios`);
    await expect(page.getByTestId('data-table-search')).toBeVisible();
    await page.getByTestId('data-table-search').fill(DECLINED);
    await expect(page.getByRole('link', { name: DECLINED, exact: true })).toBeVisible();
    await page.close();
  });
});
