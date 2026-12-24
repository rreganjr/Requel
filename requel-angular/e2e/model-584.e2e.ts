import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import { createProject, deleteProject, createUseCase, createSolutionElement } from './fixtures/api-helper';

// #584: the solution model edited in the app (on the tabs of #621): a system, two containers and a relationship that
// cites a use case, all without leaving the app; and a container moved with Move to….

const PROJECT_NAME = `e2e-model-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Model #584 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

/** Saves the open element editor and waits for the URL of the element it created. */
async function createElement(page: Page, name: string, technology?: string): Promise<void> {
  await page.locator('#name').fill(name);
  if (technology) await page.locator('#technology').fill(technology);
  await Promise.all([
    page.waitForURL(/\/model\/elements\/[A-Z]{2}-\w{6}$/),
    page.getByTestId('element-save').click(),
  ]);
  await expect(page.getByTestId('element-name')).toHaveValue(name);
}

/** Picks a row in the open entity selector by searching for its name. */
async function pick(page: Page, name: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  await dialog.getByTestId('entity-selector-search').fill(name);
  await dialog.getByTestId('entity-selector-row').filter({ hasText: name }).first().click();
}

test.describe('Edit the solution model in the app (#584)', () => {

  test('creates a system, two containers and a relationship citing a use case', async ({ adminContext, request }) => {
    const ts = Date.now();
    const useCase = await createUseCase(request, PROJECT_NAME, `Place an order ${ts}`, '', `Shopper ${ts}`);
    const page = await adminContext.newPage();

    // The empty model says it is optional.
    await page.goto(`/projects/${enc}/model`);
    await expect(page.getByTestId('model-empty')).toContainText('optional');

    // A system, then a container from its page.
    await page.getByTestId('model-add').click();
    await page.getByRole('menuitem', { name: 'New system' }).click();
    await expect(page.getByTestId('element-kind')).toHaveText('System');
    await createElement(page, `Shop ${ts}`);
    await page.getByTestId('element-add-child').click();
    await expect(page.getByTestId('element-kind')).toHaveText('Container');
    await expect(page.getByTestId('element-parent')).toHaveText(`Shop ${ts}`);
    await createElement(page, `Web App ${ts}`, 'Angular');

    // The second container from the selected system on the Model page (#621).
    await page.goto(`/projects/${enc}/model?tab=elements`);
    await page.getByTestId('model-tree-node').filter({ hasText: `Shop ${ts}` }).click();
    await expect(page.getByTestId('model-inspector-name')).toHaveText(`Shop ${ts}`);
    await page.getByTestId('model-add-child').click();
    await createElement(page, `API ${ts}`, 'Spring Boot');

    // Back on the page as it was: both containers sit under the system in the tree.
    await page.getByTestId('element-back').click();
    await expect(page.getByTestId('model-inspector-name')).toHaveText(`Shop ${ts}`);
    await expect(page.getByTestId('model-tree-name')).toHaveText([`Shop ${ts}`, `API ${ts}`, `Web App ${ts}`]);
    await expect(page.getByTestId('model-child-link')).toHaveText([`API ${ts}`, `Web App ${ts}`]);

    // A relationship from the web app to the API.
    await page.getByTestId('model-tree-node').filter({ hasText: `Web App ${ts}` }).click();
    await expect(page.getByTestId('model-inspector-name')).toHaveText(`Web App ${ts}`);
    await page.getByTestId('model-inspector-edit').click();
    await page.getByTestId('element-new-relationship').click();
    await expect(page.getByTestId('relationship-from')).toHaveText(`Web App ${ts}`);
    await page.getByTestId('relationship-choose-to').click();
    await pick(page, `API ${ts}`);
    await expect(page.getByTestId('relationship-to')).toHaveText(`API ${ts}`);
    await page.locator('#technology').fill('HTTPS');
    await Promise.all([
      page.waitForURL(/\/model\/relationships\/[A-Z]{2}-\w{6}$/),
      page.getByTestId('relationship-save').click(),
    ]);

    // It cites the use case.
    await page.getByTestId('relationship-add-use-case').click();
    await pick(page, useCase.name);
    await expect(page.getByTestId('relationship-use-case-row')).toContainText(useCase.name);

    // The Model page lists it, and the use case shows what realizes it.
    await page.goto(`/projects/${enc}/model?tab=relationships`);
    await expect(page.getByTestId('model-relationship-row')).toContainText(`Web App ${ts} → API ${ts}`);
    await page.goto(`/projects/${enc}/use-cases/${useCase.id}?tab=traceability`);
    await expect(page.getByTestId('use-case-realized-by-row')).toContainText(`Web App ${ts} → API ${ts}`);
    await page.close();
  });

  test('moves a container to another system with Move to…', async ({ adminContext, request }) => {
    const ts = Date.now();
    const store = await createSolutionElement(request, PROJECT_NAME, `Store ${ts}`, 'SYSTEM');
    await createSolutionElement(request, PROJECT_NAME, `Billing ${ts}`, 'SYSTEM');
    const worker = await createSolutionElement(request, PROJECT_NAME, `Worker ${ts}`, 'CONTAINER', store.id);

    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/model/elements/${worker.id}`);
    await expect(page.getByTestId('element-parent')).toHaveText(`Store ${ts}`);
    await page.getByTestId('element-move').click();
    await page.getByTestId('element-move-select').click();
    // Only systems are offered, and not the one it is in.
    await expect(page.getByRole('option', { name: `Store ${ts} (System)` })).toHaveCount(0);
    await page.getByRole('option', { name: `Billing ${ts} (System)` }).click();
    await page.getByTestId('element-move-confirm').click();
    await expect(page.getByTestId('element-parent')).toHaveText(`Billing ${ts}`);
    await page.close();
  });
});
