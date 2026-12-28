import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  addGoalToUseCase, addUserStakeholder, createActor, createGoal, createGoalRelation, createNonUserStakeholder, createProject, createStory,
  createUseCase, deleteProject, GoalFixture, tagGoal, updateGoal,
} from './fixtures/api-helper';
import { GoalEditorPage } from './pages/GoalEditorPage';

// #627: a saved goal opens on its statement: prose for someone who can't edit it, the form for someone
// who can. The goals it's related to and what references it are on the other tabs, and what was typed in
// the form is kept while they are used.

const PROJECT_NAME = `e2e-goal-page-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const TEXT = 'Riders can board without cash.\n\nThe same goes for:\n  - fare waivers\n  - daily caps\n\nNobody <b>asks</b> a driver.';
const ts = Date.now();
const BROAD = `Reduce barriers to riding ${ts}`;
const LONG = `Honor the daily fare cap ${ts} for every rider on every line, whatever the card, the phone or the ticket they board with, `
  + 'also when a transfer takes them past midnight and into the next fare day';
const urlOf = (goal: GoalFixture) => `/projects/${enc}/goals/${goal.id}`;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Goal page #627 e2e project');
  // Someone who can see the project but not edit its goals.
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
  await createGoal(request, PROJECT_NAME, BROAD);
  await createGoal(request, PROJECT_NAME, LONG);
  await createStory(request, PROJECT_NAME, `Tap without cash ${ts}`);
  await createActor(request, PROJECT_NAME, `Rider ${ts}`);
  await createNonUserStakeholder(request, PROJECT_NAME, `Transit board ${ts}`);
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

/** A goal that refines one goal, and that another, with a very long name, refines. */
async function relatedGoal(request: Parameters<typeof createGoal>[0], name: string): Promise<GoalFixture> {
  const goal = await createGoal(request, PROJECT_NAME, `${name} ${Date.now()}`, TEXT);
  await createGoalRelation(request, PROJECT_NAME, goal.name, BROAD, 'Refines');
  await createGoalRelation(request, PROJECT_NAME, LONG, goal.name, 'Refines');
  return goal;
}

/** Opens the goal once its live updates are on, for a test that changes it from outside. */
async function openLive(page: Page, goal: GoalFixture): Promise<void> {
  const subscribed = page.waitForResponse(r => r.url().includes('/events/stream/subscriptions')
    && r.request().method() === 'POST' && r.status() === 200);
  await page.goto(urlOf(goal));
  await subscribed;
}

async function addReference(page: Page, type: string, name: string): Promise<void> {
  await page.getByTestId('goal-add-referrer').click();
  const dialog = page.getByRole('dialog', { name: 'Add Reference' });
  await dialog.getByTestId('entity-selector-search').fill(name);
  await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/commands/AddGoalToGoalContainer') && r.ok()),
    dialog.getByTestId('entity-selector-row').filter({ hasText: name }).click(),
  ]);
  await expect(page.getByTestId(type).getByTestId('goal-referrer-row').filter({ hasText: name })).toBeVisible();
}

test.describe('Goal page (#627)', () => {

  test('someone who cannot edit reads the goal and its tags, and follows its links without any actions', async ({ projectContext, request }) => {
    const goal = await relatedGoal(request, 'Keep fares accessible');
    await tagGoal(request, PROJECT_NAME, goal.id, 'fares');
    const useCase = await createUseCase(request, PROJECT_NAME, `Tap a fare card ${Date.now()}`);
    await addGoalToUseCase(request, PROJECT_NAME, useCase.id, goal.id);
    const page = await projectContext.newPage();
    const editor = new GoalEditorPage(page);
    await page.goto(urlOf(goal));

    const paragraphs = editor.reader().locator('p');
    await expect(paragraphs).toHaveCount(3);
    // innerText is what is shown, so the line breaks have to be there on the page.
    expect(await paragraphs.nth(1).evaluate((p: HTMLElement) => p.innerText)).toBe('The same goes for:\n  - fare waivers\n  - daily caps');
    await expect(paragraphs.nth(2)).toHaveText('Nobody <b>asks</b> a driver.');
    await expect(editor.reader().getByTestId('tag-chip')).toHaveText('fares');
    for (const id of ['goal-edit-form', 'goal-save', 'goal-copy', 'goal-delete', 'tag-manage', 'tag-remove']) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }

    // The owning project refers to the goal too, and isn't one of its references.
    await expect(page.getByTestId('goal-editor-count-traceability')).toHaveText('1');
    await editor.openTab('traceability');
    await expect(page.getByTestId('goal-referrer-row')).toHaveCount(1);
    await expect(page.getByTestId('goal-project-traceability')).toBeVisible();
    await editor.openTab('related');
    await expect(page.getByTestId('goal-relation-row')).toHaveCount(2);
    for (const id of ['goal-add-referrer', 'goal-remove-referrer', 'goal-add-relation', 'goal-remove-relation']) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }
    await editor.openTab('notes');
    await page.reload();
    await expect(page.getByTestId('goal-editor-panel-notes')).toBeVisible();

    // A related goal opens on its own statement.
    await editor.openTab('related');
    await page.getByTestId('goal-relation-row').filter({ hasText: BROAD }).getByTestId('goal-relation-link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(BROAD);
    await expect(editor.reader()).toBeVisible();
    await page.close();
  });

  test('someone who can edit starts on the form; what they typed is kept while they use the other tabs', async ({ adminContext, request }) => {
    const goal = await createGoal(request, PROJECT_NAME, `Kept draft ${Date.now()}`, 'First draft.');
    const useCase = await createUseCase(request, PROJECT_NAME, `Board with a card ${Date.now()}`);
    const page = await adminContext.newPage();
    const editor = new GoalEditorPage(page);
    await openLive(page, goal);
    await expect(editor.reader()).toHaveCount(0);
    await editor.fillDescription(TEXT);

    // Relating and referencing the goal changes it, but nothing that was typed.
    await editor.openTab('related');
    await expect(page.getByTestId('goal-relations-empty')).toBeVisible();
    await editor.addRelation(BROAD, 'Refines');
    await editor.expectRelationType(BROAD, 'Refines');
    await expect(page.getByTestId('goal-editor-count-related')).toHaveText('1');
    // Nor does someone else relating it, and saving it as it is.
    await createGoalRelation(request, PROJECT_NAME, LONG, goal.name, 'Supports');
    await updateGoal(request, goal, goal.name, 'First draft.');
    await editor.expectRelationType(LONG, 'Supported by');
    await expect(page.getByTestId('goal-remove-relation')).toHaveCount(1);

    await editor.openTab('traceability');
    await expect(page.getByTestId('goal-referenced-by-empty')).toBeVisible();
    await addReference(page, 'goal-stories', `Tap without cash ${ts}`);
    await addReference(page, 'goal-use-cases', useCase.name);
    await addReference(page, 'goal-other-references', `Rider ${ts}`);
    await addReference(page, 'goal-other-references', `Transit board ${ts}`);
    await expect(page.getByTestId('goal-other-references').locator('.rq-rel-row-meta')).toHaveText(['Actor', 'Stakeholder']);
    await expect(page.getByTestId('goal-editor-count-traceability')).toHaveText('4');
    await expect(page.getByTestId('goal-update-banner')).toHaveCount(0);

    await editor.openTab('goal');
    await editor.expectDescriptionValue(TEXT);
    await editor.save();
    await expect(editor.saveButton()).toBeDisabled();
    await page.reload();
    await editor.expectDescriptionValue(TEXT);

    // Each can be taken away again, a stakeholder too.
    await editor.openTab('traceability');
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/RemoveGoalFromGoalContainer') && r.ok()),
      page.getByTestId('goal-referrer-row').filter({ hasText: 'Transit board' }).getByTestId('goal-remove-referrer').click(),
    ]);
    await expect(page.getByTestId('goal-editor-count-traceability')).toHaveText('3');
    await expect(page.getByTestId('goal-add-referrer').locator('button')).toBeFocused();
    await editor.openTab('related');
    await editor.removeRelation(BROAD);
    await editor.expectRelationNotInTable(BROAD);
    await expect(page.getByTestId('goal-editor-count-related')).toHaveText('1');
    await page.close();
  });

  test('tags are managed on the goal without saving it', async ({ adminContext, request }) => {
    const goal = await createGoal(request, PROJECT_NAME, `Tagged ${Date.now()}`, 'Short.');
    const page = await adminContext.newPage();
    await page.goto(urlOf(goal));
    await expect(page.getByTestId('tag-add-form')).toHaveCount(0);
    await page.getByTestId('tag-manage').click();
    await page.getByTestId('tag-value-input').fill('accessibility');
    await page.getByTestId('tag-add').click();
    await expect(page.getByTestId('tag-chip')).toHaveText(/accessibility/);
    await page.getByTestId('tag-manage').click();
    await expect(page.getByTestId('tag-remove')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('tag-chip')).toHaveText('accessibility');
    await page.close();
  });

  test('the list and the graph are each at their own address, and the list works when the graph does not', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(500, '/diagrams/goals');
    const goal = await relatedGoal(request, 'Two views');
    const page = await adminContext.newPage();
    const editor = new GoalEditorPage(page);
    await page.route('**/diagrams/goals**', route => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
    await page.goto(`${urlOf(goal)}?tab=related`);
    await expect(page.getByTestId('goal-relation-type')).toHaveText(['Refines', 'Refined by']);
    await expect(page.getByTestId('goal-relation-name')).toHaveText([BROAD, LONG]);

    await editor.showRelatedAs('Graph');
    await page.waitForURL(/view=graph/);
    await expect(page.getByTestId('diagram-error')).toBeVisible();
    await editor.showRelatedAs('List');
    await expect(page.getByTestId('goal-relation-row')).toHaveCount(2);
    await expect(page).not.toHaveURL(/view=/);

    await page.unroute('**/diagrams/goals**');
    await page.goBack();
    const svg = page.getByTestId('goal-graph-diagram').getByTestId('diagram-svg');
    await expect(svg.locator('g.node')).toHaveCount(3);
    await page.reload();
    await expect(svg.locator('g.node.focus')).toContainText('Two views');
    // A relation added here shows in the graph too.
    const other = await createGoal(request, PROJECT_NAME, `Drawn as well ${Date.now()}`);
    await editor.addRelation(other.name, 'Depends on');
    await expect(svg.locator('g.node')).toHaveCount(4);
    await expect(page.getByTestId('goal-editor-count-related')).toHaveText('3');
    await page.close();
  });

  test('a change from elsewhere shows at once, or warns on any tab while there are unsaved changes', async ({ adminContext, request }) => {
    const goal = await createGoal(request, PROJECT_NAME, `Two editors ${Date.now()}`, 'Short.');
    const page = await adminContext.newPage();
    const editor = new GoalEditorPage(page);
    await openLive(page, goal);
    await editor.expectDescriptionValue('Short.');
    await updateGoal(request, goal, goal.name, 'Shorter.');
    await editor.expectDescriptionValue('Shorter.');

    await editor.fillDescription('Mine.');
    await editor.openTab('related');
    await updateGoal(request, goal, goal.name, 'Theirs.');
    await expect(page.getByTestId('goal-update-banner')).toBeVisible();
    await editor.openTab('goal');
    await editor.expectDescriptionValue('Mine.');
    await page.getByTestId('goal-update-banner').getByRole('button', { name: 'Reload' }).click();
    await editor.expectDescriptionValue('Theirs.');
    await expect(page.getByTestId('goal-update-banner')).toHaveCount(0);
    await page.close();
  });

  test('a save over a change it has not heard of is refused, keeps the text and offers the other version', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/EditGoal');
    const goal = await createGoal(request, PROJECT_NAME, `Not over theirs ${Date.now()}`, 'As opened.');
    const page = await adminContext.newPage();
    await page.route('**/api/events/stream**', route => route.abort());
    const editor = new GoalEditorPage(page);
    await page.goto(urlOf(goal));
    await editor.fillDescription('Mine.');
    await updateGoal(request, goal, goal.name, 'Theirs.');

    await page.getByTestId('goal-save').click();
    await expect(page.getByTestId('goal-editor-error')).toContainText('nothing was saved. Your changes are still here.');
    await editor.expectDescriptionValue('Mine.');
    await page.getByTestId('goal-update-banner').getByRole('button', { name: 'Reload' }).click();
    await editor.expectDescriptionValue('Theirs.');
    await expect(page.getByTestId('goal-editor-error')).toHaveCount(0);
    await editor.fillDescription('Theirs, and mine.');
    await editor.save();
    await expect(page.getByTestId('goal-editor-error')).toHaveCount(0);
    await page.close();
  });

  test('leaving for a related goal asks about unsaved changes, and takes none of them along', async ({ adminContext, request }) => {
    const goal = await relatedGoal(request, 'Left behind');
    const page = await adminContext.newPage();
    const editor = new GoalEditorPage(page);
    await page.goto(urlOf(goal));
    await editor.fillDescription('Not saved.');
    await editor.openTab('related');
    const open = page.getByTestId('goal-relation-row').filter({ hasText: BROAD }).getByTestId('goal-relation-link');
    page.once('dialog', dialog => dialog.dismiss());
    await open.click();
    await expect(page.getByTestId('goal-editor-panel-related')).toBeVisible();
    page.once('dialog', dialog => dialog.accept());
    await open.click();
    await editor.expectNameValue(BROAD);
    await editor.expectDescriptionValue(BROAD);
    await expect(editor.saveButton()).toBeDisabled();

    // A question about this goal goes with it: the answer would be for the other one.
    await page.getByTestId('goal-delete').click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('goal-editor-panel-related')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Yes' })).toHaveCount(0);
    await editor.openTab('goal');
    await editor.expectDescriptionValue(TEXT);
    await page.close();
  });

  for (const role of ['editor', 'reader'] as const) {
    test(`with the keyboard, in a narrow window, as ${role === 'editor' ? 'an editor' : 'a reader'}`, async ({ adminContext, projectContext, request }) => {
      const goal = await relatedGoal(request, `A goal in a narrow window, for a ${role}`);
      const useCase = await createUseCase(request, PROJECT_NAME, `${LONG.slice(0, 160)} ${role}`);
      await addGoalToUseCase(request, PROJECT_NAME, useCase.id, goal.id);
      const page = await (role === 'editor' ? adminContext : projectContext).newPage();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(urlOf(goal));
      await expect(page.getByTestId(role === 'editor' ? 'goal-edit-form' : 'goal-reader')).toBeVisible();

      for (const [tab, panel] of [['related', 'goal-related-list'], ['traceability', 'goal-use-cases'], ['goal', role === 'editor' ? 'goal-edit-form' : 'goal-reader']]) {
        await page.getByTestId(`goal-editor-tab-${tab}`).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByTestId(panel)).toBeVisible();
        const box = (await page.getByTestId(panel).boundingBox())!;
        expect(box.x, tab).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, tab).toBeLessThanOrEqual(390);
        expect(await page.evaluate(() => document.documentElement.scrollWidth), tab).toBeLessThanOrEqual(390);
      }

      await page.goto(`${urlOf(goal)}?tab=related`);
      const row = page.getByTestId('goal-relation-row').filter({ hasText: LONG });
      const link = row.getByTestId('goal-relation-link');
      await new GoalEditorPage(page).showRelatedAs('Graph');
      await expect(page.locator('g.node.focus')).toBeVisible();
      const graph = (await page.getByTestId('goal-graph-diagram').boundingBox())!;
      expect(graph.x + graph.width).toBeLessThanOrEqual(390);
      await page.goBack();
      await expect(link).toBeVisible();
      const target = (await link.boundingBox())!;
      expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(24);
      expect(target.x + target.width).toBeLessThanOrEqual(390);
      await link.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(LONG);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await page.close();
    });
  }
});
