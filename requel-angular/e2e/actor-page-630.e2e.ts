import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  ActorFixture, addActorToStory, addActorToUseCase, addGoalToActor, addUserStakeholder, createActor, createGoal, createProject,
  createStory, createUseCase, deleteProject, updateActor,
} from './fixtures/api-helper';
import { ActorEditorPage, ActorListPage } from './pages/ActorEditorPage';
import { UseCaseEditorPage } from './pages/UseCaseEditorPage';

// #630: the Actors list says where each actor is used, and an actor opens on its description, or its form
// for someone who can edit it. Traceability has its goals, and its role in each use case and story.

const PROJECT_NAME = `e2e-actor-page-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const urlOf = (actor: ActorFixture) => `/projects/${enc}/actors/${actor.id}`;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Actor page #630 e2e project');
  // Someone who can see the project but not edit its actors.
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
  await createActor(request, PROJECT_NAME, 'Operator', 'Runs the station.');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

/** Nothing on the page makes it scroll sideways. */
async function expectFits(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

/** Opens the actor once its live updates are on, for a test that changes it from outside. */
async function openLive(page: Page, actor: ActorFixture): Promise<void> {
  const subscribed = page.waitForResponse(r => r.url().includes('/events/stream/subscriptions')
    && r.request().method() === 'POST' && r.status() === 200);
  await page.goto(urlOf(actor));
  await subscribed;
}

test.describe('Actor page (#630)', () => {

  test('a reader finds an actor by its uses, reads it, and follows its links without any actions', async ({ projectContext, request }) => {
    const ts = Date.now();
    const rider = await createActor(request, PROJECT_NAME, `Rider ${ts}`, 'Takes a trip.\n\nTaps a fare card to board.');
    const tap = await createUseCase(request, PROJECT_NAME, `Tap a card ${ts}`, '', rider.name);
    const report = await createUseCase(request, PROJECT_NAME, `Report a card ${ts}`, '', 'Operator');
    await addActorToUseCase(request, PROJECT_NAME, report.id, rider.id);
    const story = await createStory(request, PROJECT_NAME, `No cash ${ts}`, 'Success', '', rider.name);
    // Both the primary actor and an additional one, which is one use.
    await addActorToStory(request, PROJECT_NAME, story.id, rider.id);
    await addGoalToActor(request, PROJECT_NAME, rider.id, (await createGoal(request, PROJECT_NAME, `Fair fares ${ts}`)).id);
    const terminal = await updateActor(request, await createActor(request, PROJECT_NAME, `Terminal ${ts}`), { kind: 'SYSTEM' });

    const page = await projectContext.newPage();
    const list = new ActorListPage(page);
    const actor = new ActorEditorPage(page);
    await list.goto(PROJECT_NAME);
    await expect(page.getByTestId('actor-list-new')).toHaveCount(0);
    await list.searchFor(String(ts));
    const row = (name: string) => page.getByRole('row').filter({ hasText: name });
    await expect(row(rider.name).getByTestId('actor-usage')).toHaveText('2 use cases · 1 story');
    await expect(row(rider.name).locator('.dt-item-tag')).toHaveText('Person');
    await expect(row(terminal.name).getByTestId('actor-usage')).toHaveText('No use cases or stories');
    await expect(row(terminal.name).locator('.dt-item-tag')).toHaveText('System');
    // The most used first, and that is how the list comes back.
    await page.getByRole('columnheader', { name: 'Used in' }).click();
    await page.getByRole('columnheader', { name: 'Used in' }).click();
    await expect(page.locator('tr.dt-row').first()).toContainText(rider.name);
    await row(rider.name).getByTestId('actor-open').click();

    await expect(actor.reader().locator('.rq-prose > p')).toHaveText(['Takes a trip.', 'Taps a fare card to board.']);
    await expect(page.getByTestId('actor-header-kind')).toHaveText('Person');
    await expect(page.getByTestId('actor-reader-usage')).toHaveText('1 goal · 2 use cases · 1 story');
    for (const id of ['actor-edit-form', 'actor-save', 'actor-copy', 'actor-delete']) await expect(page.getByTestId(id), id).toHaveCount(0);

    await expect(page.getByTestId('actor-editor-count-traceability')).toHaveText('4');
    await page.getByTestId('actor-view-traceability').click();
    await expect(page).toHaveURL(/\?tab=traceability$/);
    await actor.expectUse('use-case', tap.name, 'Primary actor');
    await actor.expectUse('use-case', report.name, 'Additional actor');
    await actor.expectUse('story', story.name, 'Primary actor');
    await expect(page.getByTestId('actor-goal-row')).toHaveCount(1);
    for (const id of ['actor-add-goal', 'actor-add-to-use-case', 'actor-add-to-story', 'actor-remove-goal', 'actor-remove-from-story']) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }
    await actor.openUse('use-case', report.name);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(report.name);
    await page.goBack();
    await actor.expectUse('use-case', report.name, 'Additional actor');
    await page.getByTestId('actor-back').click();
    await expect(page).toHaveURL(new RegExp(`/actors\\?.*q=${ts}`));
    await expect(page.locator('tr.dt-row').first()).toContainText(rider.name);

    // The same pages in a narrow window.
    await page.setViewportSize({ width: 390, height: 844 });
    await expectFits(page);
    await row(rider.name).getByTestId('actor-open').click();
    await expect(actor.reader()).toBeVisible();
    await expectFits(page);
    await page.getByTestId('actor-view-traceability').click();
    await actor.expectUse('use-case', tap.name, 'Primary actor');
    await expectFits(page);
    await page.close();
  });

  test('someone who can edit starts on the form; what they typed is kept while they link things', async ({ adminContext, request }) => {
    const ts = Date.now();
    const clerk = await createActor(request, PROJECT_NAME, `Clerk ${ts}`, 'Sells cards.');
    const sell = await createUseCase(request, PROJECT_NAME, `Sell a card ${ts}`, '', 'Operator');
    const refund = await createStory(request, PROJECT_NAME, `Refund a card ${ts}`);
    const lost = await createStory(request, PROJECT_NAME, `Lost card ${ts}`);
    const goal = await createGoal(request, PROJECT_NAME, `Short queues ${ts}`);
    const page = await adminContext.newPage();
    const actor = new ActorEditorPage(page);
    await openLive(page, clerk);
    await expect(actor.reader()).toHaveCount(0);
    await expect(actor.saveButton()).toBeDisabled();
    await actor.fillDescription('Sells cards.\n\nAnd refunds them.');
    await actor.selectKind('System');

    await actor.openTab('traceability');
    await expect(page.getByTestId('actor-use-cases-empty')).toBeVisible();
    await actor.addGoal(goal.name);
    await actor.expectGoalInTable(goal.name);
    await actor.addTo('use-case', sell.name);
    await actor.expectUse('use-case', sell.name, 'Additional actor');
    await actor.addTo('story', refund.name);
    await actor.expectUse('story', refund.name, 'Additional actor');
    await expect(page.getByTestId('actor-editor-count-traceability')).toHaveText('3');
    // Nor does someone else linking a goal change anything that was typed. It shows here at once.
    await addGoalToActor(request, PROJECT_NAME, clerk.id, (await createGoal(request, PROJECT_NAME, `Clean desks ${ts}`)).id);
    await actor.expectGoalInTable(`Clean desks ${ts}`);
    await expect(page.getByTestId('actor-update-banner')).toHaveCount(0);

    await actor.openTab('actor');
    await expect(page.getByTestId('actor-text')).toHaveValue('Sells cards.\n\nAnd refunds them.');
    await actor.save();
    await expect(actor.saveButton()).toBeDisabled();
    await expect(page.getByTestId('actor-header-kind')).toHaveText('System');
    await page.reload();
    await expect(page.getByTestId('actor-text')).toHaveValue('Sells cards.\n\nAnd refunds them.');
    await actor.expectKind('System');

    await actor.openTab('traceability');
    await actor.removeFrom('use-case', sell.name);
    await expect(page.getByTestId('actor-use-cases-empty')).toBeVisible();
    await actor.expectUse('story', refund.name, 'Additional actor');
    await expect(page.getByTestId('actor-add-to-use-case').getByRole('button')).toBeFocused();
    // What it is already in isn't offered again.
    await page.getByTestId('actor-add-to-story').click();
    const dialog = page.getByRole('dialog', { name: 'Add to Story' });
    await dialog.getByTestId('entity-selector-search').fill(String(ts));
    await expect(dialog.getByTestId('entity-selector-row')).toHaveText([lost.name]);
    await page.keyboard.press('Escape');
    await page.close();
  });

  test('the primary actor is changed in the use case, and the additional link stays its own', async ({ adminContext, request }) => {
    const ts = Date.now();
    const rider = await createActor(request, PROJECT_NAME, `Rider ${ts}`);
    const board = await createUseCase(request, PROJECT_NAME, `Board ${ts}`, '', rider.name);
    await addActorToUseCase(request, PROJECT_NAME, board.id, rider.id);
    const leave = await createUseCase(request, PROJECT_NAME, `Leave ${ts}`, '', rider.name);
    const page = await adminContext.newPage();
    const actor = new ActorEditorPage(page);
    const useCase = new UseCaseEditorPage(page);
    await page.goto(`${urlOf(rider)}?tab=traceability`);
    await actor.expectUse('use-case', board.name, 'Primary actor');
    // Only the additional link can be removed here.
    await expect(actor.removeButton('use-case', leave.name)).toHaveCount(0);
    await actor.removeFrom('use-case', board.name);
    await expect(actor.removeButton('use-case', board.name)).toHaveCount(0);
    await actor.expectUse('use-case', board.name, 'Primary actor');

    await actor.openUse('use-case', board.name);
    await useCase.openTab('actors');
    await expect(page.getByTestId('use-case-primary-actor-link')).toContainText(rider.name);
    await page.getByTestId('use-case-change-primary-actor').click();
    await useCase.selectPrimaryActor('Operator');
    // Saving comes back to the tab it was opened from.
    await page.getByTestId('use-case-save').click();
    await expect(page.getByTestId('use-case-primary-actor-link')).toContainText('Operator');

    await page.goto(`${urlOf(rider)}?tab=traceability`);
    await actor.expectUse('use-case', leave.name, 'Primary actor');
    await actor.expectNoUse('use-case', board.name);
    const list = new ActorListPage(page);
    await list.goto(PROJECT_NAME);
    await list.searchFor(rider.name);
    // In its own row: the others are there until the filter applies.
    await expect(page.getByRole('row').filter({ hasText: rider.name }).getByTestId('actor-usage')).toHaveText('1 use case');
    await page.close();
  });

  test('a change from elsewhere shows at once, or warns while there are unsaved changes; a save over it is refused', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/EditActor');
    const clerk = await createActor(request, PROJECT_NAME, `Two editors ${Date.now()}`, 'As opened.');
    const page = await adminContext.newPage();
    const text = page.getByTestId('actor-text');
    const actor = new ActorEditorPage(page);
    await openLive(page, clerk);
    await expect(text).toHaveValue('As opened.');
    await updateActor(request, clerk, { text: 'Theirs.' });
    await expect(text).toHaveValue('Theirs.');
    await actor.fillDescription('Mine.');
    await actor.openTab('traceability');
    await updateActor(request, clerk, { text: 'Theirs again.' });
    await expect(page.getByTestId('actor-update-banner')).toBeVisible();
    await actor.openTab('actor');
    await expect(text).toHaveValue('Mine.');
    await page.getByTestId('actor-update-banner').getByRole('button', { name: 'Reload' }).click();
    await expect(text).toHaveValue('Theirs again.');

    // Without live updates it hears of the change from the save.
    await page.route('**/api/events/stream**', route => route.abort());
    await page.reload();
    await actor.fillDescription('Mine.');
    await updateActor(request, clerk, { text: 'And theirs.' });
    await actor.saveButton().click();
    await expect(page.getByTestId('actor-error')).toContainText('nothing was saved. Your changes are still here.');
    await expect(text).toHaveValue('Mine.');
    await actor.save();
    await expect(page.getByTestId('actor-error')).toHaveCount(0);
    await page.close();
  });

  test('deletes an actor its stories can do without, and says which use case needs one', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(422, '/api/commands/DeleteActor');
    const ts = Date.now();
    const teller = await createActor(request, PROJECT_NAME, `Teller ${ts}`);
    const count = await createStory(request, PROJECT_NAME, `Count the cash ${ts}`, 'Success', '', teller.name);
    const inspector = await createActor(request, PROJECT_NAME, `Inspector ${ts}`);
    const inspect = await createUseCase(request, PROJECT_NAME, `Inspect a card ${ts}`, '', inspector.name);
    const page = await adminContext.newPage();
    const actor = new ActorEditorPage(page);
    const list = new ActorListPage(page);

    await page.goto(urlOf(teller));
    await actor.delete();
    await expect(page.getByTestId('actor-list-count')).toBeVisible();
    await list.expectActorNotInTable(teller.name);
    await page.goto(`/projects/${enc}/stories/${count.id}?tab=actors`);
    await expect(page.getByTestId('story-primary-actor-section-empty')).toBeVisible();

    await page.goto(urlOf(inspector));
    await actor.delete();
    await expect(page.getByTestId('actor-error')).toContainText(`is the primary actor for "UseCase: ${inspect.name}"`);
    await page.reload();
    await actor.expectNameValue(inspector.name);
    await page.close();
  });

  test('works with the keyboard in a narrow window', async ({ adminContext, request }) => {
    const ts = Date.now();
    const long = await createActor(request, PROJECT_NAME, `Maintenance supervisor of the harbor line and its depots ${ts}`, 'Keeps it running.');
    const story = await createStory(request, PROJECT_NAME, `Keep the harbor line running through the night without a break ${ts}`, 'Success', '', long.name);
    await addActorToStory(request, PROJECT_NAME, story.id, long.id);
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(urlOf(long));
    const actor = new ActorEditorPage(page);
    await page.getByTestId('actor-text').focus();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type(' All of it.');
    await expect(actor.saveButton()).toBeInViewport();
    await expectFits(page);
    await actor.save();

    await page.getByTestId('actor-editor-tab-traceability').focus();
    await page.keyboard.press('Enter');
    await actor.expectUse('story', story.name, 'Primary actor');
    await expectFits(page);
    const row = (await page.getByTestId('actor-story-row').boundingBox())!;
    expect(row.x + row.width).toBeLessThanOrEqual(390);
    await actor.removeButton('story', story.name).focus();
    await page.keyboard.press('Enter');
    await expect(actor.removeButton('story', story.name)).toHaveCount(0);
    await page.getByTestId('actor-story-link').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(story.name);
    await page.close();
  });
});
