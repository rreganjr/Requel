import { readFileSync } from 'node:fs';
import * as path from 'path';
import { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  createProject, deleteProject,
  createGoal, deleteGoal, GoalFixture,
  createStory, deleteStory, getStoryVersion, StoryFixture,
  createActor, deleteActor, getActorVersion, ActorFixture,
  addDomain, loadDomain,
  addIssue,
  addUserStakeholder, createNonUserStakeholder,
  itemKey,
} from './fixtures/api-helper';

const PROJECT_NAME = `e2e-open-issues-${Date.now()}`;

/**
 * Pick a severity in the min-severity dropdown. The #338 test hung in CI on a later pick: the
 * list from the previous pick was still closing, so a click either missed the trigger or hit an
 * option of the closing list, which then detached and left the click waiting until the test
 * timed out. So: wait for any open list to close (Escape if it is still open), open the dropdown,
 * click the option with a short timeout, and retry the whole pick if any step misses.
 */
async function pickSeverity(page: Page, label: string): Promise<void> {
  const listbox = page.getByRole('listbox');
  await expect(async () => {
    if (await listbox.count() > 0) {
      await page.keyboard.press('Escape');
    }
    await expect(listbox).toHaveCount(0, { timeout: 2000 });
    await page.getByTestId('open-issues-min-severity').click();
    await page.getByRole('option', { name: label }).click({ timeout: 2000 });
  }).toPass({ timeout: 15000 });
}

let goalToCleanup: GoalFixture | null = null;
let storyToCleanup: StoryFixture | null = null;
let actorToCleanup: ActorFixture | null = null;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Open issues E2E test project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.afterEach(async ({ request }) => {
  if (goalToCleanup) {
    try {
      await deleteGoal(request, goalToCleanup);
    } catch {
      // ignore
    }
    goalToCleanup = null;
  }

  if (storyToCleanup) {
    try {
      const version = await getStoryVersion(request, storyToCleanup);
      await deleteStory(request, { ...storyToCleanup, version });
    } catch {
      // ignore
    }
    storyToCleanup = null;
  }

  if (actorToCleanup) {
    try {
      const version = await getActorVersion(request, actorToCleanup);
      await deleteActor(request, { ...actorToCleanup, version });
    } catch {
      // ignore
    }
    actorToCleanup = null;
  }
});

test.describe('Open Issues', () => {

  test('no open issues shows the empty state, and no count of required ones', async ({ adminContext }) => {
    const page = await adminContext.newPage();

    await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`) && r.status() === 200),
      page.goto(`/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`),
    ]);

    await expect(page.getByTestId('open-issues-empty')).toContainText('No open issues');
    await expect(page.getByTestId('open-issues-total')).toHaveText('0 open');
    await expect(page.getByTestId('open-issues-required-count')).toHaveCount(0);

    await page.close();
  });

  test('mixed required and advisory issues show the counts and row markers', async ({ adminContext, request }) => {
    const requiredIssueText = `Required issue ${Date.now()}`;
    const optionalIssueText = `Optional issue ${Date.now()}`;

    goalToCleanup = await createGoal(request, PROJECT_NAME, `e2e-open-goal-${Date.now()}`);
    storyToCleanup = await createStory(request, PROJECT_NAME, `e2e-open-story-${Date.now()}`);

    await addIssue(request, PROJECT_NAME, 'Goal', goalToCleanup.id, requiredIssueText, true);
    await addIssue(request, PROJECT_NAME, 'Story', storyToCleanup.id, optionalIssueText, false);

    const page = await adminContext.newPage();

    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`) && r.status() === 200),
      page.goto(`/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`),
    ]);

    // The counts are of every open issue in the project, and with a dictionary loaded the
    // assistants file their own (spelling issues on names like "e2e-open-goal-..."). Compare with
    // what the page was served rather than assuming ours are the only ones.
    const issues = await response.json() as { issueText: string; mustBeResolved: boolean }[];
    expect(issues.some(i => i.issueText === requiredIssueText && i.mustBeResolved)).toBe(true);
    const required = issues.filter(i => i.mustBeResolved).length;
    await expect(page.getByTestId('open-issues-total')).toHaveText(`${issues.length} open`);
    await expect(page.getByTestId('open-issues-required-count')).toContainText(new RegExp(`^${required}\\s+requires? resolution$`));

    const requiredRow = page.getByRole('row', { name: new RegExp(requiredIssueText) });
    await expect(requiredRow.getByTestId('open-issue-required')).toContainText('Required');

    const optionalRow = page.getByRole('row', { name: new RegExp(optionalIssueText) });
    await expect(optionalRow.getByTestId('open-issue-optional')).toBeVisible();

    await page.close();
  });

  test('issues are listed by severity, highest first (#271)', async ({ adminContext, request }) => {
    const lowText = `Low issue ${Date.now()}`;
    const highText = `High issue ${Date.now()}`;

    goalToCleanup = await createGoal(request, PROJECT_NAME, `e2e-open-severity-${Date.now()}`);
    await addIssue(request, PROJECT_NAME, 'Goal', goalToCleanup.id, lowText, false, 'LOW');
    await addIssue(request, PROJECT_NAME, 'Goal', goalToCleanup.id, highText, false, 'HIGH');

    const page = await adminContext.newPage();
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`) && r.status() === 200),
      page.goto(`/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`),
    ]);

    // The server orders by severity; other tests' and the assistants' issues share the project,
    // so check the order is non-increasing rather than assuming ours are the only rows.
    const rank: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };
    const issues = await response.json() as { issueText: string; severity: string }[];
    expect(issues.every(i => i.severity in rank)).toBe(true);
    const ranks = issues.map(i => rank[i.severity]);
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a));

    await expect(page.getByRole('row', { name: new RegExp(highText) })
      .getByTestId('open-issue-severity')).toHaveText('High');
    // The first row on the page is a High one.
    await expect(page.getByTestId('open-issue-severity').first()).toHaveAttribute('data-severity', 'HIGH');

    await page.close();
  });

  test('the severity filter narrows the rows without reloading (#338)', async ({ adminContext, request }) => {
    const tag = `sev338-${Date.now()}`;
    const lowText = `${tag} low`;
    const mediumText = `${tag} medium`;
    const highText = `${tag} high`;

    goalToCleanup = await createGoal(request, PROJECT_NAME, `e2e-open-min-severity-${Date.now()}`);
    await addIssue(request, PROJECT_NAME, 'Goal', goalToCleanup.id, lowText, false, 'LOW');
    await addIssue(request, PROJECT_NAME, 'Goal', goalToCleanup.id, mediumText, false, 'MEDIUM');
    await addIssue(request, PROJECT_NAME, 'Goal', goalToCleanup.id, highText, false, 'HIGH');

    const page = await adminContext.newPage();
    let loads = 0;
    page.on('response', r => {
      if (r.url().includes('/api/projects/') && r.url().includes('/open-issues')) loads++;
    });
    await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`) && r.status() === 200),
      page.goto(`/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`),
    ]);
    // Other tests' and the assistants' issues share the project: search down to ours.
    await page.getByTestId('data-table-search').fill(tag);
    const ours = page.getByTestId('open-issue-text').filter({ hasText: tag });
    await expect(ours).toHaveCount(3);

    await pickSeverity(page, 'High only');
    await expect(ours).toHaveCount(1);
    await expect(ours).toHaveText(highText);

    await pickSeverity(page, 'Medium and up');
    await expect(ours).toHaveCount(2);
    await expect(page.getByTestId('open-issue-text').filter({ hasText: lowText })).toHaveCount(0);

    await pickSeverity(page, 'All severities');
    await expect(ours).toHaveCount(3);
    expect(loads).toBe(1);

    await page.close();
  });

  test('clicking issue entity link navigates to actor and story editors', async ({ adminContext, request }) => {
    const actorIssueText = `Actor issue ${Date.now()}`;
    const storyIssueText = `Story issue ${Date.now()}`;

    actorToCleanup = await createActor(request, PROJECT_NAME, `e2e-open-actor-${Date.now()}`);
    storyToCleanup = await createStory(request, PROJECT_NAME, `e2e-open-story-nav-${Date.now()}`);

    await addIssue(request, PROJECT_NAME, 'Actor', actorToCleanup.id, actorIssueText, true);
    await addIssue(request, PROJECT_NAME, 'Story', storyToCleanup.id, storyIssueText, false);

    const page = await adminContext.newPage();

    await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`) && r.status() === 200),
      page.goto(`/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`),
    ]);

    const actorRow = page.getByRole('row', { name: new RegExp(actorIssueText) });
    await actorRow.getByTestId('open-issue-entity-link').click();
    await page.waitForURL(new RegExp(`/projects/${encodeURIComponent(PROJECT_NAME)}/actors/${await itemKey(request, PROJECT_NAME, 'actors', actorToCleanup.id)}\\?tab=notes$`));
    // #630: an actor opens at the issue, on its Notes & issues tab.
    await expect(page.getByTestId('annotation-issue').getByText(actorIssueText)).toBeVisible();

    await Promise.all([
      page.goBack(),
      page.waitForResponse(r => r.url().includes(`/api/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`) && r.status() === 200),
      page.waitForURL(new RegExp(`/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues$`)),
    ]);

    const storyRow = page.getByRole('row', { name: new RegExp(storyIssueText) });
    await storyRow.getByTestId('open-issue-entity-link').click();
    await page.waitForURL(new RegExp(`/projects/${encodeURIComponent(PROJECT_NAME)}/stories/${await itemKey(request, PROJECT_NAME, 'stories', storyToCleanup.id)}\\?tab=notes$`));
    // #626: a story opens at the issue, on its Notes & issues tab.
    await expect(page.getByText(storyIssueText)).toBeVisible();

    await page.close();
  });

  test('load failure shows error banner', async ({ adminContext, apiErrors }) => {
    apiErrors.expect(500, '/open-issues');
    const page = await adminContext.newPage();

    await page.route(`**/api/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`, async route => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'INTERNAL_ERROR',
          message: 'boom',
        }),
      });
    });

    await page.goto(`/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`);
    await expect(page.getByTestId('open-issues-error')).toContainText('Failed to load open issues.');

    await page.close();
  });


  test('an open-text question is answered in its row, with the stakeholder that is there (#647)', async ({ adminContext, projectContext, request, apiErrors }) => {
    apiErrors.expect(422, '/api/commands/ResolveIssue');
    const name = `Open issues 647 ${Date.now()}`;
    const url = `/projects/${encodeURIComponent(name)}/open-issues`;
    await createProject(request, name, '');
    const page = await adminContext.newPage();
    try {
      await loadDomain(request, readFileSync(path.resolve(process.cwd(), 'e2e', 'fixtures', 'domain-647.xml'), 'utf-8'));
      await addDomain(request, name, 'e2e-domain-647');
      await addUserStakeholder(request, name, 'project', ['com.rreganjr.requel.annotation.Annotation[Edit]']);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(url);
      const toggle = page.getByRole('button', { name: 'Open issue: Who approves refunds?' });
      await toggle.focus();
      await page.keyboard.press('Enter');
      const text = page.getByTestId('issue-answer-text');
      await expect(text).toBeVisible();
      await text.focus();
      await page.keyboard.type('Finance Team');
      await expect(page.getByTestId('issue-answer-save')).toContainText('add stakeholder');
      const box = (await page.getByTestId('issue-answer').boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(390);

      // someone adds that stakeholder meanwhile
      await createNonUserStakeholder(request, name, 'Finance Team');
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('issue-answer-error')).toContainText('already has a stakeholder named "Finance Team"');
      await expect(text).toHaveValue('Finance Team');
      await expect(page.getByTestId('issue-answer-existing')).toContainText('Finance Team');
      await text.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('open-issues-notice')).toHaveText('Answer saved and linked to the stakeholder “Finance Team”.');

      // without permission to edit stakeholders an answer is only kept
      const other = await projectContext.newPage();
      await other.goto(url);
      await other.getByRole('button', { name: 'Open issue: What makes this shop different?' }).click();
      await expect(other.getByTestId('issue-answer-save')).toHaveText('Save answer');
      // the admin answers it first
      await page.getByRole('button', { name: 'Open issue: What makes this shop different?' }).click();
      await page.getByTestId('issue-answer-text').fill('Made to order');
      await page.getByTestId('issue-answer-save').click();
      await expect(page.getByTestId('open-issues-empty')).toBeVisible();
      await other.getByTestId('issue-answer-text').fill('Fast delivery');
      await other.getByTestId('issue-answer-save').click();
      await expect(other.getByTestId('open-issues-notice')).toHaveText('This question was answered since: "Made to order".');
      await expect(other.getByTestId('open-issues-empty')).toBeVisible();
      await other.close();
    } finally {
      await page.close();
      await deleteProject(request, name).catch(() => undefined);
    }
  });
});
