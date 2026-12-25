import { test, expect } from './fixtures/auth';
import { addIssue, addUserStakeholder, createGoal, createProject, createStory, deleteProject } from './fixtures/api-helper';

// #615: the project overview: what needs attention, coverage that agrees with the Traceability page,
// and the actions someone who can only read the project doesn't get.

const PROJECT_NAME = `e2e-brief-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Project brief #615 e2e project');
  const goal = await createGoal(request, PROJECT_NAME, `e2e-brief-goal-${Date.now()}`);
  await createStory(request, PROJECT_NAME, `e2e-brief-story-${Date.now()}`);
  await addIssue(request, PROJECT_NAME, 'Goal', goal.id, 'Blocks the brief', true);
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Project brief (#615)', () => {

  test('shows the blocking issues, and coverage that agrees with the traceability page', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}`);
    await expect(page.getByTestId('workspace-open-issues')).toContainText(/\d+ blocking issues?/);
    // #622: the link goes to those, not to every open issue.
    await expect(page.getByTestId('workspace-open-issues-link')).toHaveAttribute('href', `/projects/${enc}/open-issues?scope=required`);

    // The story has no goal and is in no use case: two gaps, one story.
    await expect(page.getByTestId('workspace-coverage-Goal')).toContainText('1 of 1 with gaps');
    await expect(page.getByTestId('workspace-coverage-Story')).toContainText('1 of 1 with gaps');
    await expect(page.getByTestId('workspace-coverage-UseCase')).toContainText('None to check');
    await expect(page.getByTestId('workspace-coverage-SolutionElement')).toHaveCount(0);

    await page.getByTestId('workspace-traceability').click();
    await page.waitForURL(new RegExp(`/projects/${enc}/traceability$`));
    await expect(page.getByTestId('trace-coverage-Story')).toContainText('1 of 1 with gaps');
    await page.getByTestId('trace-coverage-Story').getByTestId('trace-view-gaps').click();
    await expect(page.getByTestId('trace-gap-STORY_WITHOUT_GOAL')).toContainText('e2e-brief-story');
    await expect(page.getByTestId('trace-gap-STORY_NOT_IN_USE_CASE')).toContainText('e2e-brief-story');
    await page.close();
  });

  test('opens a tool in place with the keyboard, and closes it again', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}`);
    const entry = page.getByTestId('workspace-tool-annotations');
    await entry.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('workspace-project-annotations')).toBeVisible();
    await expect(entry).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('workspace-project-annotations')).toBeHidden();
    await page.close();
  });

  test('offers someone who can only read the project no edit or delete', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await page.goto(`/projects/${enc}`);
    await expect(page.getByTestId('workspace-coverage-Goal')).toContainText('1 of 1 with gaps');
    await expect(page.getByTestId('project-export')).toBeVisible();
    await expect(page.getByTestId('workspace-edit')).toHaveCount(0);
    await expect(page.getByTestId('workspace-delete')).toHaveCount(0);
    await page.close();
  });
});
