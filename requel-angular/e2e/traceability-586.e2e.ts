import { test, expect } from './fixtures/auth';
import {
  createProject, deleteProject, createActor, createGoal, createUseCase, addGoalToUseCase,
  createSolutionElement, createModelRelationship,
  itemKey,
} from './fixtures/api-helper';

// #586: the solution side of traceability. A goal's row shows the elements and relationships
// realizing its use cases; an element no cited relationship reaches and a use case no
// relationship cites are gaps; the gaps filter by kind, and the filter survives a reload.

const PROJECT_NAME = `e2e-trace-model-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Traceability #586 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Traceability: the solution model (#586)', () => {

  test('model columns, model gaps and the kind filter', async ({ adminContext, request }) => {
    const ts = Date.now();
    const clerk = await createActor(request, PROJECT_NAME, `Clerk ${ts}`);
    const goal = await createGoal(request, PROJECT_NAME, `Fast checkout ${ts}`, 'Check out quickly.');
    const checkOut = await createUseCase(request, PROJECT_NAME, `Check out ${ts}`, '', clerk.name);
    await addGoalToUseCase(request, PROJECT_NAME, checkOut.id, goal.id);
    const refund = await createUseCase(request, PROJECT_NAME, `Refund ${ts}`, '', clerk.name);
    const shop = await createSolutionElement(request, PROJECT_NAME, `Shop ${ts}`, 'SYSTEM');
    const till = await createSolutionElement(request, PROJECT_NAME, `Till ${ts}`, 'CONTAINER', shop.id);
    const ledger = await createSolutionElement(request, PROJECT_NAME, `Ledger ${ts}`, 'CONTAINER', shop.id);
    await createModelRelationship(request, PROJECT_NAME, { type: 'Actor', id: clerk.id },
      { type: 'SolutionElement', id: till.id }, 'Rings up', '', [checkOut.id]);
    await createModelRelationship(request, PROJECT_NAME, { type: 'SolutionElement', id: till.id },
      { type: 'SolutionElement', id: ledger.id }, 'Posts sales');

    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/traceability?view=goals&matrix=1`);

    // The goal's row names the element and the relationship that realize its use case.
    const row = page.getByTestId('trace-goal-row').filter({ hasText: goal.name });
    await expect(row).toContainText(till.name);
    await expect(row).toContainText(`${clerk.name} → ${till.name}`);

    await page.getByTestId('trace-view-gaps').click();
    // Till covers Shop; Ledger is reached only by an uncited relationship. Refund is cited by none.
    const elementGaps = page.getByTestId('trace-gap-ELEMENT_WITHOUT_USE_CASE');
    await expect(elementGaps).toContainText(ledger.name);
    await expect(elementGaps).not.toContainText(till.name);
    await expect(elementGaps).not.toContainText(shop.name);
    const useCaseGaps = page.getByTestId('trace-gap-USE_CASE_NOT_REALIZED');
    await expect(useCaseGaps).toContainText(refund.name);
    await expect(useCaseGaps).not.toContainText(checkOut.name);

    // Filter to the element gaps; the choice is in the URL and survives a reload.
    await page.getByTestId('trace-type-SolutionElement').click();
    await page.waitForURL(/kinds=ELEMENT_WITHOUT_USE_CASE/);
    await expect(elementGaps).toBeVisible();
    await expect(useCaseGaps).toHaveCount(0);
    await expect(page.getByTestId('trace-gaps-count')).toHaveText(/^\s*Showing 1 of \d+ findings\s*$/);

    await page.reload();
    await expect(page.getByTestId('trace-gap-ELEMENT_WITHOUT_USE_CASE')).toContainText(ledger.name);
    await expect(page.getByTestId('trace-gap-USE_CASE_NOT_REALIZED')).toHaveCount(0);

    // The gap's link opens the element.
    await page.getByTestId('trace-gap-ELEMENT_WITHOUT_USE_CASE').getByRole('link', { name: ledger.name }).click();
    await page.waitForURL(new RegExp(`/projects/${enc}/model/elements/${await itemKey(request, PROJECT_NAME, 'solution-elements', ledger.id)}$`));

    await page.close();
  });
});
