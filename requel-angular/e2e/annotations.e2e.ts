import { test, expect } from './fixtures/auth';
import {
  createProject, deleteProject,
  createGoal, deleteGoal,
  addNote, addIssue, addPosition, addArgument,
  GoalFixture,
  itemKey,
} from './fixtures/api-helper';
import { GoalEditorPage, GoalListPage } from './pages/GoalEditorPage';

// All annotation tests share one project; each test gets its own goal for isolation.
// Deleting the goal cascades to its annotations, so no per-annotation cleanup is needed.
// NOTE: the NLP assistant auto-creates lexical issues on every new goal, so locators must
// be scoped by the specific text the test creates — never rely on being the only annotation.
const PROJECT_NAME = `e2e-annotations-${Date.now()}`;
let goalFixture: GoalFixture | null = null;
let projectId = 0;

test.beforeAll(async ({ request }) => {
  projectId = (await createProject(request, PROJECT_NAME, 'Annotations E2E project')).id;
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.afterEach(async ({ request }) => {
  if (goalFixture) {
    try { await deleteGoal(request, goalFixture); } catch { /* best-effort */ }
    goalFixture = null;
  }
});

test.describe('Annotations (IBIS)', () => {

  // #615: the overview keeps the project's own annotations behind an entry of Project tools.
  test('an issue on the project links from Open issues to its place on the overview', async ({ adminContext, request }) => {
    const text = `e2e project issue ${Date.now()}`;
    await addIssue(request, PROJECT_NAME, 'Project', projectId, text, true);
    const page = await adminContext.newPage();
    await page.goto(`/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`);
    await page.getByRole('row').filter({ hasText: text }).getByTestId('open-issue-entity-link').click();
    await page.waitForURL(/#annotations$/);
    await expect(page.getByTestId('workspace-tool-annotations')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('workspace-project-annotations')
      .getByTestId('annotation-issue').filter({ hasText: text })).toBeInViewport();
    await page.close();
  });

  test('add issue to goal → appears in annotations section', async ({ adminContext, request }) => {
    const issueText = 'This is a test issue';
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-issue-${Date.now()}`);

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    await new GoalEditorPage(page).openTab('notes');

    const annotations = page.getByTestId('annotations-section');
    await expect(annotations).toBeVisible();
    await page.getByTestId('annotation-add-issue').click();
    await page.getByTestId('annotation-issue-text').fill(issueText);

    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditIssue')),
      page.getByTestId('annotation-save-issue').click(),
    ]);

    // Scope to the specific issue — the NLP assistant adds its own issues automatically
    const issueItem = page.getByTestId('annotation-issue').filter({ hasText: issueText });
    await expect(issueItem).toContainText(issueText);
    await expect(issueItem.getByTestId('annotation-issue-badge')).toContainText('Issue');

    await page.close();
  });

  // #387: Review with AI beside Save. CI runs with AI off, so the review calls are stubbed for the
  // first case: available, queued, running, then done; the second checks the real server hides it.
  test('Review with AI: disabled while editing, follows the run, reloads the annotations (#387)', async ({ adminContext, request }) => {
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-ai-review-${Date.now()}`);
    const page = await adminContext.newPage();

    const statuses = ['QUEUED', 'RUNNING', 'SUCCEEDED'];
    let reviewed = false;
    const runBody = (status: string) => JSON.stringify({ runId: 'e2e-run', status,
      createdAt: new Date().toISOString(), completedAt: null, errorKind: null, errorSummary: null,
      summary: null, findings: status === 'SUCCEEDED'
        ? [{ findingType: 'AMBIGUOUS', kind: 'ISSUE', severity: 'MEDIUM', text: 'Vague', state: 'ACTIVE', annotationId: 1 }]
        : [] });
    await page.route('**/api/ai/reviews/availability?**', route => route.fulfill({
      contentType: 'application/json', body: JSON.stringify({ available: true, reason: null }) }));
    await page.route('**/api/ai/reviews?**', route => {
      if (route.request().method() === 'POST') {
        reviewed = true;
        return route.fulfill({ status: 202, contentType: 'application/json',
          body: JSON.stringify({ runId: 'e2e-run', policyRunId: null }) });
      }
      if (!reviewed) return route.fulfill({ status: 204 });
      return route.fulfill({ contentType: 'application/json', body: runBody(statuses.shift() ?? 'SUCCEEDED') });
    });

    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);

    const button = page.getByTestId('ai-review-button').locator('button');
    await expect(button).toBeEnabled();
    // It sits with Save, over the details form.
    await expect(page.locator('.form-actions').getByTestId('ai-review-button')).toBeVisible();

    // Unsaved edits: the review would read the old text, so it waits for Save.
    const name = page.getByTestId('goal-name');
    await name.fill(goalFixture.name + ' (edited)');
    await expect(button).toBeDisabled();
    // Drop the edit (a reload gives a pristine form) rather than saving it.
    await page.reload();
    await expect(button).toBeEnabled();

    // The findings show on their tab, which has to be open to load them again.
    const editor = new GoalEditorPage(page);
    await editor.openTab('notes');
    await editor.openTab('goal');
    const annotationsReload = page.waitForResponse(r => r.url().includes('/api/annotations')
      && r.request().method() === 'GET' && reviewed && statuses.length === 0);
    await button.click();
    await expect(page.getByTestId('ai-review-status'))
      .toHaveText('AI review done: 1 issue, under Notes & issues.', { timeout: 20_000 });
    await annotationsReload;
    await expect(button).toBeEnabled();

    await page.close();
  });

  test('Review with AI is absent when AI is off on the server (#387)', async ({ adminContext, request }) => {
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-ai-off-${Date.now()}`);
    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    const availability = page.waitForResponse(r => r.url().includes('/api/ai/reviews/availability'));
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    const body = await (await availability).json();
    expect(body.available).toBe(false);
    await expect(page.getByTestId('goal-save')).toBeVisible();
    await expect(page.getByTestId('ai-review-button')).toHaveCount(0);
    await page.close();
  });

  test('add issue with High severity → badge shows High and it lists above a Medium issue (#271)', async ({ adminContext, request }) => {
    const mediumText = `Medium issue ${Date.now()}`;
    const highText = `High issue ${Date.now()}`;
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-severity-${Date.now()}`);
    // Created first, so id order alone would list it above the High one.
    await addIssue(request, PROJECT_NAME, 'Goal', goalFixture.id, mediumText);

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    await new GoalEditorPage(page).openTab('notes');

    await expect(page.getByTestId('annotations-section')).toBeVisible();
    await page.getByTestId('annotation-add-issue').click();
    await page.getByTestId('annotation-issue-text').fill(highText);
    await page.getByTestId('annotation-issue-severity').click();
    await page.getByRole('option', { name: 'High', exact: true }).click();

    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditIssue')),
      page.getByTestId('annotation-save-issue').click(),
    ]);

    const highItem = page.getByTestId('annotation-issue').filter({ hasText: highText });
    await expect(highItem.getByTestId('annotation-issue-severity-badge')).toHaveText('High');
    const mediumItem = page.getByTestId('annotation-issue').filter({ hasText: mediumText });
    await expect(mediumItem.getByTestId('annotation-issue-severity-badge')).toHaveText('Medium');

    // Severity first, then creation order; the assistant's lexical issues are Low, so they sort
    // below both.
    const texts = await page.getByTestId('annotation-issue').allTextContents();
    const highIndex = texts.findIndex(t => t.includes(highText));
    const mediumIndex = texts.findIndex(t => t.includes(mediumText));
    expect(highIndex).toBeGreaterThanOrEqual(0);
    expect(highIndex).toBeLessThan(mediumIndex);

    await page.close();
  });

  test('add position to issue → nested under issue', async ({ adminContext, request }) => {
    const issueText = 'Issue needing a position';
    const positionText = 'This is a test position';
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-pos-${Date.now()}`);
    await addIssue(request, PROJECT_NAME, 'Goal', goalFixture.id, issueText);

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    await new GoalEditorPage(page).openTab('notes');

    // Scope to our issue — NLP issues are also present
    const issueItem = page.getByTestId('annotation-issue').filter({ hasText: issueText });
    await expect(issueItem).toBeVisible({ timeout: 5000 });

    await issueItem.getByRole('button', { name: 'Add Position' }).click();
    await issueItem.getByTestId('annotation-position-text').fill(positionText);

    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditPosition')),
      issueItem.getByTestId('annotation-save-position').click(),
    ]);

    const positionItem = issueItem.getByTestId('annotation-position').filter({ hasText: positionText });
    await expect(positionItem).toContainText(positionText);
    await expect(positionItem.getByTestId('annotation-position-badge')).toContainText('Position');

    await page.close();
  });

  test('add argument to position → nested under position', async ({ adminContext, request }) => {
    const issueText = 'Issue with position';
    const positionText = 'Position needing an argument';
    const argText = 'This supports the position';
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-arg-${Date.now()}`);
    const issue = await addIssue(request, PROJECT_NAME, 'Goal', goalFixture.id, issueText);
    await addPosition(request, PROJECT_NAME, issue.id, positionText);

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    await new GoalEditorPage(page).openTab('notes');

    // Scope to our issue, then our position within it
    const issueItem = page.getByTestId('annotation-issue').filter({ hasText: issueText });
    const positionItem = issueItem.getByTestId('annotation-position').filter({ hasText: positionText });
    await expect(positionItem).toBeVisible({ timeout: 5000 });

    await positionItem.getByRole('button', { name: 'Add Argument' }).click();
    await positionItem.getByTestId('annotation-argument-text').fill(argText);
    // support level defaults to 'For' — leave as-is

    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditArgument')),
      positionItem.getByTestId('annotation-save-argument').click(),
    ]);

    await expect(positionItem.getByTestId('annotation-argument').filter({ hasText: argText })).toBeVisible();

    await page.close();
  });

  test('resolve issue → status shows Resolved', async ({ adminContext, request }) => {
    const issueText = 'Issue to resolve';
    const positionText = 'Proposed resolution';
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-resolve-${Date.now()}`);
    const issue = await addIssue(request, PROJECT_NAME, 'Goal', goalFixture.id, issueText);
    await addPosition(request, PROJECT_NAME, issue.id, positionText);

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    await new GoalEditorPage(page).openTab('notes');

    const issueItem = page.getByTestId('annotation-issue').filter({ hasText: issueText });
    const positionItem = issueItem.getByTestId('annotation-position').filter({ hasText: positionText });
    await expect(positionItem).toBeVisible({ timeout: 5000 });

    // A plain position (Add Position) resolves with "Resolve" (#386), not "Ignore".
    await expect(positionItem.getByTestId('annotation-resolve-issue')).toContainText('Resolve');
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/ResolveIssue')),
      positionItem.getByTestId('annotation-resolve-issue').click(),
    ]);

    // After resolution the issue item gains the .resolved class
    const resolvedIssue = page.locator('[data-testid="annotation-issue"][data-resolved="true"]', { hasText: issueText });
    await expect(resolvedIssue).toBeVisible();
    await expect(
      resolvedIssue.getByTestId('annotation-issue-badge')
    ).toContainText('Resolved');

    await page.close();
  });

  test('open-issues page shows unresolved issue; click navigates to goal', async ({ adminContext, request }) => {
    const issueText = 'An unresolved open issue';
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-open-${Date.now()}`);
    await addIssue(request, PROJECT_NAME, 'Goal', goalFixture.id, issueText);

    const page = await adminContext.newPage();
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/open-issues') && r.status() === 200),
      page.goto(`/projects/${encodeURIComponent(PROJECT_NAME)}/open-issues`),
    ]);

    // Get the table row that contains our specific issue text, then click its entity link
    const issueRow = page.getByRole('row', { name: new RegExp(issueText) });
    await expect(issueRow).toBeVisible();
    await issueRow.getByTestId('open-issue-entity-link').click();

    // #627: at the tab the issue is on.
    await page.waitForURL(new RegExp(`/goals/${await itemKey(request, PROJECT_NAME, 'goals', goalFixture.id)}\\?tab=notes$`));
    await expect(page.getByTestId('annotation-issue').filter({ hasText: issueText })).toBeVisible();

    await page.close();
  });

  test('add note to goal → appears in annotations section', async ({ adminContext, request }) => {
    const noteText = 'This is a test note';
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-note-${Date.now()}`);

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    await new GoalEditorPage(page).openTab('notes');

    const annotations = page.getByTestId('annotations-section');
    await expect(annotations).toBeVisible();
    await page.getByTestId('annotation-add-note').click();
    await page.getByTestId('annotation-note-text').fill(noteText);

    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditNote')),
      page.getByTestId('annotation-save-note').click(),
    ]);

    // Scope to the specific note text — the NLP assistant doesn't add notes, but
    // future test runs against the same goal might, so we filter defensively.
    const noteItem = page.getByTestId('annotation-note').filter({ hasText: noteText });
    await expect(noteItem).toContainText(noteText);
    await expect(noteItem.getByTestId('annotation-note-badge')).toContainText('Note');

    await page.close();
  });

  test('delete note → note removed from annotations section', async ({ adminContext, request }) => {
    const noteText = 'Note marked for deletion';
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-del-note-${Date.now()}`);
    await addNote(request, PROJECT_NAME, 'Goal', goalFixture.id, noteText);

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    await new GoalEditorPage(page).openTab('notes');

    const noteItem = page.getByTestId('annotation-note').filter({ hasText: noteText });
    await expect(noteItem).toBeVisible({ timeout: 5000 });

    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/DeleteNote')),
      noteItem.getByTestId('annotation-delete-note').click(),
    ]);

    // After the load() refresh the note item should be gone.
    await expect(noteItem).toHaveCount(0);

    await page.close();
  });

  test('delete issue → issue removed from annotations section', async ({ adminContext, request }) => {
    const issueText = 'Issue marked for deletion';
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-del-issue-${Date.now()}`);
    await addIssue(request, PROJECT_NAME, 'Goal', goalFixture.id, issueText);

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    await new GoalEditorPage(page).openTab('notes');

    const issueItem = page.getByTestId('annotation-issue').filter({ hasText: issueText });
    await expect(issueItem).toBeVisible({ timeout: 5000 });

    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/DeleteIssue')),
      issueItem.getByTestId('annotation-delete-issue').click(),
    ]);

    // The exact issue text disappears; NLP-generated lexical issues remain.
    await expect(issueItem).toHaveCount(0);

    await page.close();
  });

  test('delete position → position (and its arguments) removed from issue', async ({ adminContext, request }) => {
    const issueText = 'Issue whose position is deleted';
    const positionText = 'Position marked for deletion';
    const argText = 'Argument that should also disappear';
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-del-pos-${Date.now()}`);
    const issue = await addIssue(request, PROJECT_NAME, 'Goal', goalFixture.id, issueText);
    const position = await addPosition(request, PROJECT_NAME, issue.id, positionText);
    // Add an argument so we can verify it cascades away with the position.
    await addArgument(request, PROJECT_NAME, position.id, argText, 'For');

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    await new GoalEditorPage(page).openTab('notes');

    const issueItem = page.getByTestId('annotation-issue').filter({ hasText: issueText });
    const positionItem = issueItem.getByTestId('annotation-position').filter({ hasText: positionText });
    await expect(positionItem).toBeVisible({ timeout: 5000 });
    // Sanity: the argument is initially rendered under the position.
    await expect(positionItem.getByTestId('annotation-argument').filter({ hasText: argText })).toBeVisible();

    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/DeletePosition')),
      positionItem.getByTestId('annotation-delete-position').click(),
    ]);

    // Position gone, and so are any arguments that were nested under it.
    await expect(positionItem).toHaveCount(0);
    await expect(issueItem.getByTestId('annotation-argument').filter({ hasText: argText })).toHaveCount(0);
    // Parent issue is still present; only the position+arg subtree was removed.
    await expect(issueItem).toBeVisible();

    await page.close();
  });

  test('delete argument → argument removed from position', async ({ adminContext, request }) => {
    const issueText = 'Issue with an argument to delete';
    const positionText = 'Position keeping its place';
    const argText = 'Argument marked for deletion';
    goalFixture = await createGoal(request, PROJECT_NAME, `e2e-ann-del-arg-${Date.now()}`);
    const issue = await addIssue(request, PROJECT_NAME, 'Goal', goalFixture.id, issueText);
    const position = await addPosition(request, PROJECT_NAME, issue.id, positionText);
    await addArgument(request, PROJECT_NAME, position.id, argText, 'For');

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalFixture.name);
    await new GoalEditorPage(page).openTab('notes');

    const issueItem = page.getByTestId('annotation-issue').filter({ hasText: issueText });
    const positionItem = issueItem.getByTestId('annotation-position').filter({ hasText: positionText });
    const argItem = positionItem.getByTestId('annotation-argument').filter({ hasText: argText });
    await expect(argItem).toBeVisible({ timeout: 5000 });

    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/DeleteArgument')),
      argItem.getByTestId('annotation-delete-argument').click(),
    ]);

    // Argument is gone; the parent position remains so we can still see its label.
    await expect(argItem).toHaveCount(0);
    await expect(positionItem).toBeVisible();
    await expect(positionItem).toContainText(positionText);

    await page.close();
  });

});
