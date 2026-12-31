import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  addUserStakeholder, createGoal, createProject, createStory, deferSource, deleteProject, linkSource, recordSource, updateGoal,
} from './fixtures/api-helper';

// #640: References. The sources are recorded through the commands, as an import or an AI client does; the pages only read them.
const PROJECT_NAME = `References-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const REFERENCES = `/projects/${enc}/references`;
const SPEC = ['doc', 'docs/pilot 2026/reader-spec (v2).pdf'] as const;
const POLICY = ['doc', 'fare-policy'] as const;
const NOTES = ['doc', 'workshop-notes'] as const;
/** The server refuses an encoded slash in an address, so the page writes it another way. */
const SPEC_PAGE = `${REFERENCES}/doc/docs~2Fpilot%202026~2Freader-spec%20%28v2%29.pdf`;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'References #640 e2e project');
  // Someone who can see the project but not change it.
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
  const source = ([system, externalId]: readonly [string, string], more: object) =>
    recordSource(request, PROJECT_NAME, { system, externalId, ...more });
  await source(SPEC, { title: 'Reader pilot specification', kind: 'specification', note: 'Reader behavior during the pilot.',
    locatorType: 'URL', locator: 'https://example.com/reader-spec', contentHash: 'v1' });
  await source(POLICY, { title: 'Fare policy 2026', kind: 'policy' });
  await source(NOTES, { title: 'Workshop notes', kind: 'meeting notes' });
  await recordSource(request, PROJECT_NAME, { system: 'jira', externalId: 'FARE-12' });

  const cap = await createGoal(request, PROJECT_NAME, 'Honor the daily fare cap', 'Riders never pay more than the cap.');
  const refund = await createGoal(request, PROJECT_NAME, 'Refund a double tap', 'A second tap is refunded.');
  const story = await createStory(request, PROJECT_NAME, 'Board without cash');
  const link = (entityType: string, entityId: number, fragment: string, relation?: 'CITES') => linkSource(request, PROJECT_NAME,
    { entityType, entityId, system: SPEC[0], externalId: SPEC[1], fragment, relation });
  await link('Goal', refund.id, '§ 4.1 Refunds');
  // The source is ingested again without that section, and the other goal is edited after it was built.
  await source(SPEC, { contentHash: 'v2' });
  await link('Goal', cap.id, '§ 2.1 Fare rules');
  await link('Goal', cap.id, '§ 2.4 Transfers');
  await link('Story', story.id, '§ 3.2 Reader flow');
  await link('Goal', cap.id, '§ 9 Glossary', 'CITES');
  await updateGoal(request, cap, 'Honor the daily fare cap', 'Riders never pay more than the cap, transfers included.');

  await deferSource(request, PROJECT_NAME, NOTES, SPEC, 'The specification was agreed after the workshop.');
  await deferSource(request, PROJECT_NAME, SPEC, POLICY, 'The policy governs caps and waivers.');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

const row = (page: Page, name: string) => page.getByTestId('reference-row').filter({ hasText: name });
const item = (page: Page, name: string) => page.getByTestId('source-item').filter({ hasText: name });

test.describe('References (#640)', () => {
  test('from Project tools to a source, its items, and back to the list as it was', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}`);
    await page.getByTestId('workspace-tool-references').click();
    await page.waitForURL(`**${REFERENCES}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('References');
    await expect(page.getByTestId('references-count')).toHaveText('4 sources');
    // Nothing is linked to it, and it is still listed.
    await expect(row(page, 'FARE-12').locator('a.count')).toHaveCount(0);
    // Two goals and a story, of which one has two sections.
    await expect(row(page, 'Reader pilot').getByTestId('reference-derived')).toHaveText('3');
    await expect(row(page, 'Reader pilot').getByTestId('reference-citing')).toHaveText('1');

    await page.getByTestId('data-table-search').fill('docs/pilot');
    await expect(page.getByTestId('reference-row')).toHaveCount(1);
    await page.getByTestId('reference-derived').click();
    await page.waitForURL(`**${SPEC_PAGE}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reader pilot specification');
    await expect(page.getByTestId('breadcrumb')).toContainText('References');
    await expect(page.getByTestId('reference-open')).toHaveAttribute('href', 'https://example.com/reader-spec');

    await expect(page.getByTestId('source-item')).toHaveCount(3);
    await expect(item(page, 'Honor the daily fare cap').getByTestId('source-item-fragment')).toHaveText(['§ 2.1 Fare rules', '§ 2.4 Transfers']);
    await expect(item(page, 'Honor the daily fare cap').getByTestId('source-item-edited')).toHaveCount(2);
    await expect(item(page, 'Refund a double tap').getByTestId('source-item-absent')).toBeVisible();
    await page.getByTestId('reference-tab-cites').click();
    await expect(page.getByTestId('source-item-fragment')).toHaveText(['§ 9 Glossary']);

    await page.getByTestId('source-item-link').click();
    await page.waitForURL(`**/projects/${enc}/goals/GO-*`);
    await page.goBack();
    await expect(page.getByTestId('reference-tab-cites')).toHaveAttribute('aria-current', 'page');
    await page.getByTestId('reference-back').click();
    await page.waitForURL(`**${REFERENCES}?q=docs%2Fpilot`);
    await expect(page.getByTestId('reference-row').locator('.rq-item-link')).toBeFocused();
  });

  test("a source's own address opens it after a reload, for someone who can only read the project", async ({ projectContext, apiErrors }) => {
    apiErrors.expect(404, '/sources/items');
    const page = await projectContext.newPage();
    await page.goto(`${SPEC_PAGE}?type=Story`);
    await expect(page.getByTestId('source-item-link')).toHaveText(['Board without cash']);
    await page.reload();
    await expect(page.getByTestId('source-items-count')).toHaveText('1 of 3 items');
    await page.goto(`${REFERENCES}/doc/no-such-source`);
    await expect(page.getByTestId('reference-missing')).toContainText('no-such-source');
  });

  test('precedence: the source to follow, through another one and either way round', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`${SPEC_PAGE}?tab=precedence`);
    await expect(page.getByTestId('precedence-result')).toContainText('Follow Fare policy 2026 where the two disagree.');
    await expect(page.getByTestId('precedence-note')).toHaveText('The policy governs caps and waivers.');
    await expect(page.getByTestId('precedence-relations').locator('li')).toContainText(['defers to Fare policy 2026', 'takes precedence over Workshop notes']);

    await page.getByTestId('precedence-relations').getByRole('link', { name: 'Workshop notes' }).click();
    await page.waitForURL(`**${REFERENCES}/doc/workshop-notes?tab=precedence`);
    const choose = async (name: string) => {
      await page.getByRole('combobox', { name: 'Compare this source with' }).click();
      await page.getByRole('option', { name }).click();
    };
    await choose('Fare policy 2026');
    await expect(page.getByTestId('precedence-result')).toContainText('Follow Fare policy 2026');
    await expect(page.getByTestId('precedence-chain').locator('li')).toHaveCount(2);
    await choose('FARE-12');
    await expect(page.getByTestId('precedence-none')).toBeVisible();

    await page.goto(`${REFERENCES}/doc/fare-policy?tab=precedence&with=doc%2Fworkshop-notes`);
    await expect(page.getByTestId('precedence-result')).toContainText('Follow Fare policy 2026');
    await expect(page.getByTestId('precedence-chain').locator('li')).toHaveCount(2);
  });

  test('a narrow page shows all of it without scrolling sideways', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [url, testid] of [[SPEC_PAGE, 'source-items'], [`${SPEC_PAGE}?tab=precedence`, 'precedence-result']]) {
      await page.goto(url);
      await expect(page.getByTestId(testid)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  });
});
