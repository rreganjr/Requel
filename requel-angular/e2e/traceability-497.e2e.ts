import { test, expect } from './fixtures/auth';
import { createProject, deleteProject, createGoal, itemKey } from './fixtures/api-helper';

// #497, #617: the overview's traceability link opens Coverage; a goal nothing realizes is counted there,
// listed under its gap, and marked in Goal links and the matrix.

const PROJECT_NAME = `e2e-trace-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Traceability #497 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Traceability (#497)', () => {

  test('from the overview through coverage, gaps, goal links and the matrix', async ({ adminContext, request }) => {
    const goal = await createGoal(request, PROJECT_NAME, `e2e-lonely-goal-${Date.now()}`, 'Nothing realizes this.');

    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}`);
    await page.getByTestId('workspace-traceability').click();
    await page.waitForURL(new RegExp(`/projects/${enc}/traceability$`));

    // Coverage: one goal, with a gap. Its link opens Gaps at the goals, with the focus on the group.
    await expect(page.getByTestId('trace-coverage-Goal')).toContainText('1 of 1 with gaps');
    await expect(page.getByTestId('trace-badge-gaps')).toHaveCount(0);
    await page.getByTestId('trace-coverage-Goal').getByTestId('trace-view-gaps').click();
    await page.waitForURL(/view=gaps&kinds=GOAL_NOT_REALIZED/);
    const gap = page.getByTestId('trace-gap-GOAL_NOT_REALIZED');
    await expect(gap).toContainText(goal.name);
    await expect(gap.getByRole('button', { name: /Goals without a story or use case/ })).toBeFocused();

    // Back returns to Coverage; the goal is a gap in Goal links and in the matrix too.
    await page.goBack();
    await expect(page.getByTestId('trace-coverage')).toBeVisible();
    await page.getByTestId('trace-view-goals').click();
    await page.getByTestId('trace-goal-item').filter({ hasText: goal.name }).click();
    await page.waitForURL(/view=goals&goal=GO-/);
    await expect(page.getByTestId('trace-goal-detail')).toContainText('No story or use case realizes it.');
    await page.getByTestId('trace-open-matrix').click();
    const row = page.getByTestId('trace-goal-row').filter({ hasText: goal.name });
    await expect(row.getByTestId('trace-not-realized')).toBeVisible();
    await page.getByTestId('trace-close-matrix').click();
    await expect(page.getByTestId('trace-goal-title')).toHaveText(goal.name);

    // #627: the goal opens at its own references, and its link comes back to it here, whichever goal
    // the page would have picked.
    await createGoal(request, PROJECT_NAME, `aa-first-goal-${Date.now()}`);
    await page.getByTestId('trace-open-goal').click();
    await page.waitForURL(/\/goals\/GO-\w{6}\?tab=traceability$/);
    await expect(page.getByTestId('goal-referenced-by-empty')).toBeVisible();
    await page.getByTestId('goal-project-traceability').click();
    await page.waitForURL(/\/traceability\?view=goals&goal=GO-\w{6}$/);
    await expect(page.getByTestId('trace-goal-item')).toHaveCount(2);
    await expect(page.getByTestId('trace-goal-title')).toHaveText(goal.name);

    // The gap's link opens the goal, and Back restores the filtered gaps.
    await page.goto(`/projects/${enc}/traceability?kinds=GOAL_NOT_REALIZED`);
    await gap.getByRole('link', { name: goal.name }).click();
    await page.waitForURL(new RegExp(`/projects/${enc}/goals/${await itemKey(request, PROJECT_NAME, 'goals', goal.id)}$`));
    await page.goBack();
    await expect(gap).toContainText(goal.name);
    await expect(page.getByTestId('trace-type-Goal')).toHaveAttribute('aria-current', 'true');

    await page.close();
  });
});
