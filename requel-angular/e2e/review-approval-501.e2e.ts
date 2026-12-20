import { test, expect } from './fixtures/auth';
import { createProject, deleteProject, createGoal } from './fixtures/api-helper';
import { GoalEditorPage } from './pages/GoalEditorPage';

// #501: a goal through review: submit it, approve it, see "Changed since approval" after an
// edit, find it with the goals list's Approved filter, and revoke the approval. The admin created
// the project, so holds Approve on every reviewable type.

const PROJECT_NAME = `e2e-review-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Review and approval #501 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Review and approval (#501)', () => {

  test('submit, approve, change, filter and revoke a goal', async ({ adminContext, request }) => {
    const name = `e2e-reviewed-${Date.now()}`;
    const goal = await createGoal(request, PROJECT_NAME, name, 'Approve me.');
    const page = await adminContext.newPage();
    const editor = new GoalEditorPage(page);
    await page.goto(`/projects/${enc}/goals/${goal.id}`);

    const badge = page.getByTestId('review-status-badge');
    await expect(badge).toHaveText('Draft');

    await page.getByTestId('review-submit').click();
    await expect(badge).toHaveText('In review');

    await page.getByTestId('review-approve').click();
    await expect(badge).toHaveText('Approved');
    await expect(page.getByTestId('review-status-approved-by')).toContainText('Approved by');
    await expect(page.getByTestId('review-status-changed')).toHaveCount(0);

    // An edit after the status changes saves (the editor took the new version) and is flagged.
    await editor.fillDescription('Approve me, now with more words.');
    await editor.save();
    await expect(page.getByTestId('review-status-changed')).toBeVisible();
    await expect(page.getByTestId('review-approve')).toHaveText(/Re-approve/);

    // The goals list, filtered to Approved, shows it with the changed flag.
    await page.goto(`/projects/${enc}/goals?review=Approved`);
    const row = page.getByRole('row').filter({ hasText: name });
    await expect(row).toBeVisible();
    await expect(row.getByTestId('review-cell-changed')).toBeVisible();
    await page.goto(`/projects/${enc}/goals?review=Draft`);
    await expect(page.getByRole('row').filter({ hasText: name })).toHaveCount(0);

    await page.goto(`/projects/${enc}/goals/${goal.id}`);
    await page.getByTestId('review-revoke').click();
    await expect(badge).toHaveText('Draft');
    await expect(page.getByTestId('review-status-approved-by')).toHaveCount(0);

    await page.close();
  });
});
