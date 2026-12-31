import { test, expect } from './fixtures/auth';
import { listUrl } from './pages/BaseListPage';
import { createProject, deleteProject, createGoal, deleteGoal, createGoalRelation, GoalFixture, itemIdFromUrl } from './fixtures/api-helper';
import { GoalListPage, GoalEditorPage } from './pages/GoalEditorPage';
import { reloadAndWaitForGet } from './helpers/navigation';

// All goal tests share one project to avoid repeated project creation overhead
const PROJECT_NAME = `e2e-goals-${Date.now()}`;
let goalToCleanup: GoalFixture | null = null;
let secondGoalToCleanup: GoalFixture | null = null;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Goals E2E test project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.afterEach(async ({ request }) => {
  if (goalToCleanup) {
    try {
      await deleteGoal(request, goalToCleanup);
    } catch {
      // may already be deleted by the test
    }
    goalToCleanup = null;
  }
  if (secondGoalToCleanup) {
    try {
      await deleteGoal(request, secondGoalToCleanup);
    } catch {
      // may already be deleted by the test
    }
    secondGoalToCleanup = null;
  }
});

test.describe('Goal management', () => {

  test('create goal → appears in goal list', async ({ adminContext, request }) => {
    const goalName = `e2e-goal-create-${Date.now()}`;
    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    const editorPage = new GoalEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickNewGoal();

    await editorPage.fillName(goalName);
    await editorPage.fillDescription('Goal created by E2E test');
    await editorPage.save();

    // After save the URL changes to /goals/<key> (#648)
    await page.waitForURL(/\/goals\/[A-Z]{2}-\w{6}/);

    // Track id from URL for cleanup
    goalToCleanup = { id: await itemIdFromUrl(request, page.url()), version: 0, name: goalName, projectName: PROJECT_NAME };

    await listPage.goto(PROJECT_NAME);
    await listPage.expectGoalInTable(goalName);

    await page.close();
  });

  test('rename goal → new name persists after save and page reload', async ({ adminContext, request }) => {
    const originalName = `e2e-goal-rename-orig-${Date.now()}`;
    const newName = `e2e-goal-rename-new-${Date.now()}`;
    const goal = await createGoal(request, PROJECT_NAME, originalName, 'Rename test goal');
    goalToCleanup = { ...goal, name: newName }; // track new name for cleanup

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    const editorPage = new GoalEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(originalName);

    await editorPage.fillName(newName);
    await editorPage.save();

    // Reload and confirm name persisted
    await reloadAndWaitForGet(page, r => /\/goals\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectNameValue(newName);

    await page.close();
  });

  test('delete goal → removed from list', async ({ adminContext, request }) => {
    const goalName = `e2e-goal-delete-${Date.now()}`;
    await createGoal(request, PROJECT_NAME, goalName, 'Delete test goal');
    goalToCleanup = null; // test deletes it

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    const editorPage = new GoalEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalName);

    await editorPage.delete();

    // Should navigate back to goal list
    await page.waitForURL(listUrl(PROJECT_NAME, 'goals'));
    await listPage.expectGoalNotInTable(goalName);

    await page.close();
  });

  test('back button navigates to goal list', async ({ adminContext, request }) => {
    const goalName = `e2e-goal-back-${Date.now()}`;
    const goal = await createGoal(request, PROJECT_NAME, goalName, 'Back button test');
    goalToCleanup = goal;

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    const editorPage = new GoalEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalName);
    await editorPage.navigateBack(PROJECT_NAME);

    await expect(page).toHaveURL(listUrl(PROJECT_NAME, 'goals'));

    await page.close();
  });

});

test.describe('Goal relations', () => {

  test('add goal relation → appears in table and persists after reload', async ({ adminContext, request }) => {
    const goalAName = `e2e-goal-rel-a-${Date.now()}`;
    const goalBName = `e2e-goal-rel-b-${Date.now()}`;
    const goalA = await createGoal(request, PROJECT_NAME, goalAName);
    const goalB = await createGoal(request, PROJECT_NAME, goalBName);
    goalToCleanup = goalA;
    secondGoalToCleanup = goalB;

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    const editorPage = new GoalEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalAName);
    await editorPage.openTab('related');

    await editorPage.addRelation(goalBName, 'Supports');
    await editorPage.expectRelationInTable(goalBName);

    // Reload to confirm the relation persisted
    await reloadAndWaitForGet(page, r => /\/goals\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectRelationInTable(goalBName);

    await page.close();
  });

  test('goal picker: focus returns to Add Relation on Escape, and stays in the relation dialog after a pick (#643)', async ({ adminContext, request }) => {
    const goalAName = `e2e-goal-focus-a-${Date.now()}`;
    const goalBName = `e2e-goal-focus-b-${Date.now()}`;
    goalToCleanup = await createGoal(request, PROJECT_NAME, goalAName);
    secondGoalToCleanup = await createGoal(request, PROJECT_NAME, goalBName);

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalAName);
    await new GoalEditorPage(page).openTab('related');

    const addRelation = page.getByTestId('goal-add-relation').locator('button');
    const picker = page.getByRole('dialog', { name: 'Select Goal' });
    await addRelation.click();
    await expect(picker).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(picker).toHaveCount(0);
    await expect(addRelation).toBeFocused();

    await addRelation.click();
    await picker.getByTestId('entity-selector-row').filter({ hasText: goalBName }).first().click();
    const relationDialog = page.getByRole('dialog', { name: `Relation to "${goalBName}"` });
    await expect(relationDialog).toBeVisible();
    // The picker finishes closing after the relation dialog opens; it must not take focus back.
    await expect(picker).toHaveCount(0);
    await expect(relationDialog.locator(':focus')).toHaveCount(1);

    await page.close();
  });

  test('directed relation type → label on this goal, inverse label on the target (#257)', async ({ adminContext, request }) => {
    const goalAName = `e2e-goal-refines-a-${Date.now()}`;
    const goalBName = `e2e-goal-refines-b-${Date.now()}`;
    const goalA = await createGoal(request, PROJECT_NAME, goalAName);
    const goalB = await createGoal(request, PROJECT_NAME, goalBName);
    goalToCleanup = goalA;
    secondGoalToCleanup = goalB;

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    const editorPage = new GoalEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalAName);
    await editorPage.openTab('related');

    await editorPage.addRelation(goalBName, 'Refines');
    await editorPage.expectRelationType(goalBName, 'Refines');

    // The target goal reads the same relation from its own side.
    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalBName);
    await editorPage.openTab('related');
    await editorPage.expectRelationType(goalAName, 'Refined by');

    await page.close();
  });

  test('remove goal relation → gone after removal', async ({ adminContext, request }) => {
    const goalAName = `e2e-goal-rmrel-a-${Date.now()}`;
    const goalBName = `e2e-goal-rmrel-b-${Date.now()}`;
    const goalA = await createGoal(request, PROJECT_NAME, goalAName);
    const goalB = await createGoal(request, PROJECT_NAME, goalBName);
    goalToCleanup = goalA;
    secondGoalToCleanup = goalB;
    await createGoalRelation(request, PROJECT_NAME, goalAName, goalBName);

    const page = await adminContext.newPage();
    const listPage = new GoalListPage(page);
    const editorPage = new GoalEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickGoal(goalAName);
    await editorPage.openTab('related');

    await editorPage.expectRelationInTable(goalBName);
    await editorPage.removeRelation(goalBName);
    await editorPage.expectRelationNotInTable(goalBName);

    await page.close();
  });

});
