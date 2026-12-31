import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  TermFixture, addUserStakeholder, copyWithTermLinks, createActor, createGoal, createProject, createStory, createTerm,
  deleteProject, getTermDetail, itemKey, updateTerm,
} from './fixtures/api-helper';
import { TermEditorPage, TermListPage } from './pages/TermEditorPage';

// #633: the Glossary is the place to look up a term. A term opens on its definition, or its form for someone who
// can edit it, and Used in groups the items by the wording they use, with a reviewed replacement of an old one.

const SOURCE = `e2e-glossary-source-${Date.now()}`;
const copies: string[] = [];

test.beforeAll(async ({ request }) => {
  await createProject(request, SOURCE, 'Glossary #633 e2e project');
  const fareCard = await createTerm(request, SOURCE, 'Fare card', 'A reusable card that a rider taps to pay.\n\nIt carries a balance.');
  await createTerm(request, SOURCE, 'Transit card', '', fareCard.id);
  await createTerm(request, SOURCE, 'Fare cap', 'The most a rider pays within a defined period.');
  await createActor(request, SOURCE, 'Rider', 'Taps a fare card to board.');
  await createStory(request, SOURCE, 'Tap without cash', 'Success', 'A rider taps a transit card, or any fare card.', 'Rider');
  await createStory(request, SOURCE, 'Replace a transit card', 'Success', 'The old one stops working.', 'Rider');
  await createGoal(request, SOURCE, 'Fair fares', 'No Transit Card costs more than another.');
  await createGoal(request, SOURCE, 'Short queues', 'Reworded since.');
});

test.afterAll(async ({ request }) => {
  for (const name of [SOURCE, ...copies]) await deleteProject(request, name);
});

/** A copy of the project, so a test can replace what it likes; with someone to read it, or to edit some of it. */
async function harbor(request: Parameters<typeof createProject>[0], permissionKeys: string[] = []) {
  const name = `e2e-glossary-${Date.now()}`;
  copies.push(name);
  const terms = await copyWithTermLinks(request, SOURCE, name, {
    'Tap without cash': ['Transit card'], 'Replace a transit card': ['Transit card'], 'Fair fares': ['Transit card'],
    'Short queues': ['Fare card'], Rider: ['Fare card'],
  });
  await addUserStakeholder(request, name, 'project', permissionKeys);
  const url = (term: TermFixture, tab?: string) => `/projects/${encodeURIComponent(name)}/terms/${term.id}${tab ? '?tab=' + tab : ''}`;
  return { name, url, fareCard: terms['Fare card'], transitCard: terms['Transit card'] };
}

/** Nothing on the page makes it scroll sideways. */
async function expectFits(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

const OLD_NAME = 'Uses “Transit card”';
const NAME = 'Uses “Fare card”';

test.describe('Glossary (#633)', () => {

  test('a reader looks a term up by its old name and sees where it is used, with nothing to change', async ({ projectContext, request }) => {
    const { name, fareCard } = await harbor(request);
    const page = await projectContext.newPage();
    const list = new TermListPage(page);
    const term = new TermEditorPage(page);
    await list.goto(name);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Glossary');
    await expect(page.getByRole('button', { name: 'New term' })).toHaveCount(0);
    await expect(page.locator('tr.dt-row')).toHaveCount(3);
    await page.getByTestId('term-type-filter').click();
    await page.getByRole('option', { name: 'Alternate names' }).click();
    await expect(page).toHaveURL(/type=alternate/);
    const row = page.locator('tr.dt-row');
    await expect(row).toHaveCount(1);
    await expect(row.locator('app-tag')).toHaveText(['Alternate name', 'Draft']);
    await row.getByTestId('term-list-related').click();

    // The preferred term, on its definition.
    await expect(page).toHaveURL(new RegExp(`/terms/${await itemKey(request, name, 'terms', fareCard.id)}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fare card');
    await expect(term.reader().locator('.rq-prose > p')).toHaveText(['A reusable card that a rider taps to pay.', 'It carries a balance.']);
    await expect(page.getByTestId('term-header-type')).toHaveText('Preferred term');
    for (const id of ['term-edit-form', 'term-save', 'term-delete']) await expect(page.getByTestId(id), id).toHaveCount(0);

    await term.clickAlternateTerm('Transit card');
    await expect(page.getByTestId('term-reader-alternate')).toHaveText('Another name for Fare card.');
    await page.getByTestId('term-preferred-link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fare card');
    await page.getByTestId('term-view-usage').click();
    await expect(page).toHaveURL(/\?tab=usage$/);
    await expect(page.getByTestId('term-editor-count-usage')).toHaveText('5');
    await term.expectUsage(OLD_NAME, ['Fair fares', 'Replace a transit card', 'Tap without cash']);
    await term.expectUsage(NAME, ['Rider', 'Tap without cash']);
    await term.expectUsage('Other references', ['Short queues']);
    await expect(page.getByTestId('term-replace')).toHaveCount(0);
    await expect(page.getByTestId('term-review-replacements')).toHaveCount(0);

    // The same pages in a narrow window.
    await page.setViewportSize({ width: 390, height: 844 });
    await expectFits(page);
    await term.usageGroup(NAME).getByTestId('term-usage-link').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rider');
    await page.goBack();
    await term.openTab('definition');
    await expectFits(page);
    // Back to the list as it was.
    await page.getByTestId('term-back').click();
    await expect(page).toHaveURL(/\/terms\?type=alternate$/);
    await expect(row).toHaveCount(1);
    await expectFits(page);
    await page.close();
  });

  test('someone who can edit starts on the form, which stays with what was saved', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/EditGlossaryTerm');
    const { name, url, fareCard, transitCard } = await harbor(request);
    const page = await adminContext.newPage();
    const term = new TermEditorPage(page);
    await page.goto(url(transitCard));
    await expect(term.reader()).toHaveCount(0);
    await expect(term.saveButton()).toBeDisabled();
    await expect(page.getByTestId('term-header-type')).toHaveText('Alternate name');
    await expect(page.getByTestId('term-canonical-select')).toContainText('Fare card');
    await term.fillText('What the first cards were called.');
    // What was typed is kept while another tab is open.
    await term.openTab('usage');
    await expect(term.usageGroup(OLD_NAME).getByTestId('term-replace')).toHaveCount(3);
    await term.openTab('definition');
    await term.save();
    await expect(term.saveButton()).toBeDisabled();
    await term.expectTextValue('What the first cards were called.');

    await expect(page.getByTestId('term-preferred-link')).toHaveText(/Open Fare card/);
    await page.getByTestId('term-preferred-link').click();
    await term.expectNameValue('Fare card');
    // A change of case only is no new name, and a name another term has is refused.
    await term.fillName('Fare Card');
    await term.save();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fare Card');
    await expect(page.getByTestId('term-alternate-row')).toHaveText([/Transit card/]);
    await term.fillName('Fare cap');
    await term.save();
    await expect(page.getByTestId('term-error')).toContainText('conflicts with an existing');
    expect((await getTermDetail(request, name, fareCard.id)).name).toBe('Fare Card');
    await term.fillName('Smart card');
    await term.save();
    await expect(page.getByTestId('term-alternate-row')).toHaveText([/Fare Card/, /Transit card/]);
    await page.close();
  });

  test('replaces an old wording in one item, or in all of them once reviewed', async ({ adminContext, request }) => {
    const { name, url, fareCard } = await harbor(request);
    const page = await adminContext.newPage();
    const term = new TermEditorPage(page);
    const sent: { referers: unknown[] }[] = [];
    page.on('request', r => { if (r.url().includes('/commands/ReplaceTermText')) sent.push(r.postDataJSON()); });
    await page.goto(url(fareCard, 'usage'));
    await expect(term.usageGroup(OLD_NAME)).toContainText('Replace with Fare card');
    await term.replaceIn(OLD_NAME, 'Fair fares');
    await expect(page.getByTestId('term-outcome-applied')).toContainText('Fair fares');
    await term.expectUsage(OLD_NAME, ['Replace a transit card', 'Tap without cash']);
    await term.expectUsage(NAME, ['Fair fares', 'Rider', 'Tap without cash']);

    // The review writes nothing, and Cancel goes back to where it was opened.
    let review = await term.reviewReplacements(OLD_NAME);
    await expect(review.getByTestId('term-review-wording')).toContainText(/Transit card.*Fare card/);
    await expect(review.getByTestId('term-review-row')).toHaveText([/Replace a transit card/, /Tap without cash/]);
    await page.keyboard.press('Escape');
    await expect(review).toBeHidden();
    await expect(term.usageGroup(OLD_NAME).getByTestId('term-review-replacements').getByRole('button')).toBeFocused();
    expect(sent).toHaveLength(1);

    // Back to another tab takes the review with it.
    await term.openTab('definition');
    await term.openTab('usage');
    review = await term.reviewReplacements(OLD_NAME);
    await page.goBack();
    await expect(page.getByTestId('term-edit-form')).toBeVisible();
    await expect(review).toBeHidden();
    await term.openTab('usage');

    review = await term.reviewReplacements(OLD_NAME);
    await review.getByTestId('term-review-confirm').click();
    await expect(review).toBeHidden();
    // An item whose own name had the old wording is listed by its new one.
    await expect(page.getByTestId('term-outcome-applied').getByRole('link')).toHaveText(['Replace a fare card', 'Tap without cash']);
    await expect(page.getByTestId('term-replace-outcome')).toBeFocused();
    expect(sent).toHaveLength(2);
    expect(sent[1].referers).toHaveLength(2);
    await expect(term.usageGroup(OLD_NAME)).toHaveCount(0);
    await term.expectUsage(NAME, ['Fair fares', 'Replace a fare card', 'Rider', 'Tap without cash']);
    await expect(page.getByTestId('term-editor-count-usage')).toHaveText('5');
    expect((await getTermDetail(request, name, fareCard.id)).synonymUses ?? []).toEqual([]);
    await page.close();
  });

  test('refuses a replacement reviewed before a rename, and reviews it again with the new name', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/ReplaceTermText');
    const { url, fareCard } = await harbor(request);
    const page = await adminContext.newPage();
    const term = new TermEditorPage(page);
    await page.goto(url(fareCard, 'usage'));
    let review = await term.reviewReplacements(OLD_NAME);
    await updateTerm(request, fareCard, { name: 'Smart card' });
    await review.getByTestId('term-review-confirm').click();
    await expect(page.getByTestId('term-replace-error')).toContainText('"Fare card" is now "Smart card", so nothing was replaced.');
    await expect(review).toBeHidden();
    await term.expectUsage(OLD_NAME, ['Fair fares', 'Replace a transit card', 'Tap without cash']);

    await page.getByTestId('term-replace-error-retry').click();
    review = page.getByRole('dialog', { name: 'Review replacements' });
    await expect(review.getByTestId('term-review-wording')).toContainText(/Transit card.*Smart card/);
    await expect(page.getByTestId('term-replace-error')).toHaveCount(0);
    await review.getByTestId('term-review-confirm').click();
    await expect(page.getByTestId('term-outcome-applied').getByRole('link')).toHaveCount(3);
    await term.expectUsage('Uses “Smart card”', ['Fair fares', 'Replace a smart card', 'Tap without cash']);
    await page.close();
  });

  test('offers the replacement only in the items the user may edit, on a page to read', async ({ projectContext, request }) => {
    const { url, transitCard } = await harbor(request, ['com.rreganjr.requel.project.Story[Edit]']);
    const page = await projectContext.newPage();
    const term = new TermEditorPage(page);
    // The alternate name's own page offers the same, toward its preferred term.
    await page.goto(url(transitCard, 'usage'));
    await expect(term.usageGroup(OLD_NAME).getByTestId('term-usage-row')).toHaveCount(3);
    await expect(term.usageGroup(OLD_NAME).getByTestId('term-replace')).toHaveCount(2);
    const review = await term.reviewReplacements(OLD_NAME);
    await expect(review.getByTestId('term-review-row')).toHaveText([/Replace a transit card/, /Tap without cash/]);
    await expect(review.getByTestId('term-review-not-editable')).toContainText('1 more item uses it');
    await review.getByTestId('term-review-confirm').click();
    await expect(page.getByTestId('term-outcome-applied').getByRole('listitem')).toHaveCount(2);
    await term.expectUsage(OLD_NAME, ['Fair fares']);
    await expect(term.usageGroup(OLD_NAME)).toContainText('The preferred term is Fare card');
    await term.openTab('definition');
    await expect(term.reader()).toBeVisible();
    await page.close();
  });

  test('works with the keyboard in a narrow window, and opens at its Notes & issues', async ({ adminContext, request }) => {
    const { url, fareCard } = await harbor(request);
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    const term = new TermEditorPage(page);
    await page.goto(url(fareCard));
    await page.locator('#text').focus();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type(' Or a pass.');
    await expect(term.saveButton()).toBeInViewport();
    await expectFits(page);
    await term.save();

    await page.getByTestId('term-editor-tab-usage').focus();
    await page.keyboard.press('Enter');
    await expectFits(page);
    await term.usageGroup(OLD_NAME).getByTestId('term-review-replacements').getByRole('button').focus();
    await page.keyboard.press('Enter');
    const review = page.getByRole('dialog', { name: 'Review replacements' });
    const box = (await review.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await review.getByTestId('term-review-confirm').getByRole('button').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('term-replace-outcome')).toBeFocused();
    await expectFits(page);

    await page.goto(url(fareCard, 'notes'));
    await expect(page.getByRole('heading', { name: 'Annotations' })).toBeVisible();
    await page.close();
  });
});
