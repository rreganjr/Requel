import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  addActorToStory, addStoryToUseCase, addUserStakeholder, createActor, createGoal, createProject, createStory, createUseCase, deleteProject,
  StoryFixture, updateStory,
} from './fixtures/api-helper';
import { StoryEditorPage } from './pages/StoryEditorPage';

// #626: a saved story opens on its text: prose for someone who can't edit it, the form for someone who
// can. What it's linked to is on the other tabs, and what was typed in the form is kept while they are used.

const PROJECT_NAME = `e2e-story-page-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const TEXT = 'The books close late every quarter.\n\nBuddy asks two things:\n  - why does it take a month?\n  - who types the orders twice?\n\n'
  + 'Nobody <b>knows</b>, so they ask the clerk.';
let clerkId = 0;
const urlOf = (story: StoryFixture) => `/projects/${enc}/stories/${story.id}`;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Story page #626 e2e project');
  // Someone who can see the project but not edit its stories.
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
  await createActor(request, PROJECT_NAME, 'Buddy');
  clerkId = (await createActor(request, PROJECT_NAME, 'Clerk')).id;
  await createGoal(request, PROJECT_NAME, 'Report on time');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

/** Opens the story once its live updates are on, for a test that changes it from outside. */
async function openLive(page: Page, story: StoryFixture): Promise<void> {
  const subscribed = page.waitForResponse(r => r.url().includes('/events/stream/subscriptions')
    && r.request().method() === 'POST' && r.status() === 200);
  await page.goto(urlOf(story));
  await subscribed;
}

/** The whole text shows: the field is as tall as what is in it. */
async function expectTextFits(page: Page): Promise<void> {
  await expect.poll(() => page.getByTestId('story-text').evaluate((el: HTMLTextAreaElement) => el.scrollHeight - el.clientHeight))
    .toBeLessThanOrEqual(1);
}

test.describe('Story page (#626)', () => {

  test('someone who cannot edit reads the whole story, and follows its links without any actions', async ({ projectContext, request }) => {
    const story = await createStory(request, PROJECT_NAME, `Close the books ${Date.now()}`, 'Success', TEXT, 'Buddy');
    const useCase = await createUseCase(request, PROJECT_NAME, `Close a quarter ${Date.now()}`, '', 'Buddy');
    await addStoryToUseCase(request, PROJECT_NAME, useCase.id, story.id);
    const page = await projectContext.newPage();
    const editor = new StoryEditorPage(page);
    await page.goto(urlOf(story));

    const paragraphs = editor.reader().locator('p');
    await expect(paragraphs).toHaveCount(3);
    // innerText is what is shown, so the line breaks have to be there on the page.
    expect(await paragraphs.nth(1).evaluate((p: HTMLElement) => p.innerText))
      .toBe('Buddy asks two things:\n  - why does it take a month?\n  - who types the orders twice?');
    await expect(paragraphs.nth(2)).toHaveText('Nobody <b>knows</b>, so they ask the clerk.');
    await expect(page.getByTestId('story-header-actor')).toHaveText('Primary actor Buddy');
    for (const id of ['story-edit-form', 'story-save', 'story-copy', 'story-delete']) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }

    // The owning project refers to the story too, and isn't one of its use cases.
    await expect(page.getByTestId('story-editor-count-traceability')).toHaveText('1');
    await editor.openTab('traceability');
    await expect(page.getByTestId('story-referrer-row')).toHaveCount(1);
    for (const id of ['story-add-goal', 'story-add-referrer', 'story-remove-referrer', 'story-add-scenario', 'story-create-scenario']) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }
    await editor.openTab('actors');
    await expect(page.getByTestId('story-primary-actor-link')).toContainText('Buddy');
    await expect(page.getByTestId('story-additional-actors-empty')).toBeVisible();
    await editor.openTab('notes');
    await page.reload();
    await expect(page.getByTestId('story-editor-panel-notes')).toBeVisible();
    await editor.openTab('traceability');
    await page.getByTestId('story-referrer-link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(useCase.name);
    await page.close();
  });

  test('someone who can edit starts on the form; what they typed is kept while they use the other tabs', async ({ adminContext, request }) => {
    const story = await createStory(request, PROJECT_NAME, `Kept draft ${Date.now()}`, 'Success', 'First draft.', 'Buddy');
    const useCase = await createUseCase(request, PROJECT_NAME, `Uses the draft ${Date.now()}`, '', 'Buddy');
    const page = await adminContext.newPage();
    const editor = new StoryEditorPage(page);
    await openLive(page, story);
    await expect(editor.reader()).toHaveCount(0);
    await editor.fillText(TEXT);

    // Linking a goal and a use case changes the story, but nothing that was typed.
    await editor.openTab('traceability');
    await editor.addGoal('Report on time');
    await editor.expectGoalInTable('Report on time');
    await page.getByTestId('story-add-referrer').click();
    const dialog = page.getByRole('dialog', { name: 'Add to Use Case' });
    await dialog.getByTestId('entity-selector-search').fill(useCase.name);
    await dialog.getByTestId('entity-selector-row').filter({ hasText: useCase.name }).click();
    await expect(page.getByTestId('story-referrer-row')).toContainText([useCase.name]);
    await expect(page.getByTestId('story-editor-count-traceability')).toHaveText('2');
    // Nor does someone else linking one, which shows here at once.
    await editor.openTab('actors');
    await addActorToStory(request, PROJECT_NAME, story.id, clerkId);
    await editor.expectAdditionalActorInTable('Clerk');
    await expect(page.getByTestId('story-update-banner')).toHaveCount(0);

    await editor.openTab('story');
    await editor.expectTextValue(TEXT);
    await editor.save();
    await expect(editor.saveButton()).toBeDisabled();
    await page.reload();
    await editor.expectTextValue(TEXT);

    await editor.openTab('traceability');
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/RemoveStoryFromStoryContainer') && r.ok()),
      page.getByTestId('story-remove-referrer').click(),
    ]);
    await expect(page.getByTestId('story-referenced-by-empty')).toBeVisible();
    await expect(page.getByTestId('story-editor-count-traceability')).toHaveText('1');
    await page.close();
  });

  test('a change from elsewhere shows at once, or warns on any tab while there are unsaved changes', async ({ adminContext, request }) => {
    const story = await createStory(request, PROJECT_NAME, `Two editors ${Date.now()}`, 'Success', 'Short.', 'Buddy');
    const page = await adminContext.newPage();
    const editor = new StoryEditorPage(page);
    await openLive(page, story);
    await editor.expectTextValue('Short.');

    // It arrives while another tab is open, and the whole of it shows on the way back.
    const long = Array.from({ length: 30 }, (_, i) => `Line ${i + 1}`).join('\n');
    await editor.openTab('actors');
    await updateStory(request, story, { text: long });
    await expect(page.getByTestId('story-text')).toHaveValue(long);
    await editor.openTab('story');
    await expectTextFits(page);

    await editor.fillText('Mine.');
    await editor.openTab('traceability');
    await updateStory(request, story, { text: 'Theirs.' });
    await expect(page.getByTestId('story-update-banner')).toBeVisible();
    await editor.openTab('story');
    await editor.expectTextValue('Mine.');
    await page.getByTestId('story-update-banner').getByRole('button', { name: 'Reload' }).click();
    await editor.expectTextValue('Theirs.');
    await expect(page.getByTestId('story-update-banner')).toHaveCount(0);
    await page.close();
  });

  test('a save over a change it has not heard of is refused, keeps the text and offers the other version', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/EditStory');
    const story = await createStory(request, PROJECT_NAME, `Not over theirs ${Date.now()}`, 'Success', 'As opened.', 'Buddy');
    const page = await adminContext.newPage();
    await page.route('**/api/events/stream**', route => route.abort());
    const editor = new StoryEditorPage(page);
    await page.goto(urlOf(story));
    await editor.fillText('Mine.');
    await updateStory(request, story, { text: 'Theirs.' });

    await page.getByTestId('story-save').click();
    await expect(page.getByTestId('story-editor-error')).toContainText('nothing was saved. Your changes are still here.');
    await editor.expectTextValue('Mine.');
    await page.getByTestId('story-update-banner').getByRole('button', { name: 'Reload' }).click();
    await editor.expectTextValue('Theirs.');
    await editor.fillText('Theirs, and mine.');
    await editor.save();
    await expect(page.getByTestId('story-editor-error')).toHaveCount(0);
    await page.close();
  });

  test('a refused save and a refused way out keep the text; discarding it is asked about once', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/EditStory');
    const story = await createStory(request, PROJECT_NAME, `Not lost ${Date.now()}`, 'Success', 'As saved.', 'Buddy');
    const page = await adminContext.newPage();
    const editor = new StoryEditorPage(page);
    await page.goto(urlOf(story));
    await editor.fillText('Not saved yet.');

    await page.route('**/api/commands/EditStory', route => route.fulfill({
      status: 409, contentType: 'application/json',
      body: JSON.stringify({ success: false, error: 'This item is being updated. Try again in a moment.', code: 'CONFLICT' }),
    }));
    await page.getByTestId('story-save').click();
    await expect(page.getByTestId('story-editor-error')).toContainText('This item is being updated.');
    await editor.expectTextValue('Not saved yet.');
    await page.unroute('**/api/commands/EditStory');

    // From another tab too.
    await editor.openTab('actors');
    page.once('dialog', dialog => dialog.dismiss());
    await page.getByTestId('story-primary-actor-link').click();
    await expect(page.getByTestId('story-editor-panel-actors')).toBeVisible();

    // A copy opens in the same page, and must not take over what was discarded on the way to it.
    page.once('dialog', dialog => dialog.accept());
    await editor.copy();
    await expect(page.getByTestId('story-editor-key-value')).toBeVisible();
    await expect(page).not.toHaveURL(/tab=/);
    await editor.expectTextValue('As saved.');
    await expect(editor.saveButton()).toBeDisabled();
    await expect(page.getByTestId('story-editor-error')).toHaveCount(0);
    await page.close();
  });

  test('changes the primary actor from the Actors tab', async ({ adminContext, request }) => {
    const story = await createStory(request, PROJECT_NAME, `Whose story ${Date.now()}`, 'Success', 'Someone does something.');
    const page = await adminContext.newPage();
    const editor = new StoryEditorPage(page);
    await page.goto(`${urlOf(story)}?tab=actors`);
    await expect(page.getByTestId('story-primary-actor-section-empty')).toBeVisible();
    await page.getByTestId('story-change-primary-actor').click();
    await expect(page.locator('#storyPrimaryActorInput')).toBeFocused();
    await editor.selectPrimaryActor('Buddy');
    await editor.save();
    await editor.openTab('actors');
    await expect(page.getByTestId('story-primary-actor-row')).toContainText('Buddy');
    await expect(page.getByTestId('story-header-actor')).toHaveText('Primary actor Buddy');
    await page.close();
  });

  test('with the keyboard, in a narrow window, Save stays in reach at the end of a long story', async ({ adminContext, request }) => {
    const story = await createStory(request, PROJECT_NAME, `Long story ${Date.now()}`, 'Success', `${TEXT}\n\n`.repeat(12).trim(), 'Buddy');
    const page = await adminContext.newPage();
    const editor = new StoryEditorPage(page);
    await page.goto(urlOf(story));
    await expectTextFits(page);

    // Going up from the end, the line being edited stays below the bar that holds Save.
    await page.getByTestId('story-text').focus();
    await page.keyboard.press('ControlOrMeta+End');
    for (let i = 0; i < 45; i++) await page.keyboard.press('ArrowUp');
    const [line, bar] = await page.evaluate(() => {
      const text = document.querySelector<HTMLTextAreaElement>('[data-testid="story-text"]')!;
      const style = getComputedStyle(text);
      const above = text.value.slice(0, text.selectionStart).split('\n').length - 1;
      return [text.getBoundingClientRect().top + parseFloat(style.paddingTop) + above * parseFloat(style.lineHeight),
        document.querySelector('.rq-form-head')!.getBoundingClientRect().bottom];
    });
    expect(line).toBeGreaterThanOrEqual(bar);

    // The text wraps onto more lines, and all of them still show.
    await page.setViewportSize({ width: 390, height: 844 });
    await expectTextFits(page);

    await page.getByTestId('story-text').focus();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type(' The end.');
    await expect(editor.saveButton()).toBeInViewport();
    const form = (await page.getByTestId('story-edit-form').boundingBox())!;
    expect(form.x + form.width).toBeLessThanOrEqual(390);
    await editor.save();

    await page.getByTestId('story-editor-tab-actors').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('story-primary-actor-row')).toBeVisible();
    await page.close();
  });
});
