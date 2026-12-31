import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures/auth';
import {
  createProject, deleteProject, createActor, createSolutionElement, createModelRelationship,
  itemKey,
} from './fixtures/api-helper';
import { ActorEditorPage } from './pages/ActorEditorPage';

// #585: the solution model's C4 views, drawn by Structurizr, on the Model page and a system's
// page, with the C4-PlantUML download and Structurizr's findings.

const PROJECT_NAME = `e2e-c4-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'C4 views #585 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('C4 views (#585)', () => {

  test('the Model page draws the context and container views, exports them and lists the findings', async ({ adminContext, request }) => {
    const ts = Date.now();
    const shopper = await createActor(request, PROJECT_NAME, `Shopper ${ts}`, 'Buys things.');
    const shop = await createSolutionElement(request, PROJECT_NAME, `Shop ${ts}`, 'SYSTEM');
    const web = await createSolutionElement(request, PROJECT_NAME, `Storefront ${ts}`, 'CONTAINER', shop.id);
    const api = await createSolutionElement(request, PROJECT_NAME, `Orders API ${ts}`, 'CONTAINER', shop.id);
    await createModelRelationship(request, PROJECT_NAME, { type: 'Actor', id: shopper.id },
      { type: 'SolutionElement', id: web.id }, 'Browses and buys', 'HTTPS');
    await createModelRelationship(request, PROJECT_NAME, { type: 'SolutionElement', id: web.id },
      { type: 'SolutionElement', id: api.id }, 'Places orders');

    const page = await adminContext.newPage();
    // Another test's system may be there too, so the address says which one.
    const shopKey = await itemKey(request, PROJECT_NAME, 'solution-elements', shop.id);
    await page.goto(`/projects/${enc}/model?system=${shopKey}`);
    const diagram = page.getByTestId('c4-diagram');
    const drawing = diagram.getByTestId('c4-drawing');
    await expect(drawing.locator('svg')).toBeVisible();
    await expect(diagram.getByTestId('diagram-error')).toHaveCount(0);
    await expect(drawing).toContainText(`Shopper ${ts}`);

    // The container view.
    await page.getByTestId('c4-view-select').click();
    await page.getByRole('option', { name: 'Containers' }).click();
    await expect(drawing).toContainText(`Orders API ${ts}`);
    await expect(diagram.getByTestId('diagram-error')).toHaveCount(0);

    // The downloads.
    for (const [item, name, holds] of [
      ['C4-PlantUML', /-container-c4\.puml$/, '!include <C4/C4_Container>'], ['PlantUML', /-container\.puml$/, '@startuml'],
    ] as const) {
      await diagram.getByTestId('c4-export').click();
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('menuitem', { name: item, exact: true }).click(),
      ]);
      expect(download.suggestedFilename()).toMatch(name);
      expect(readFileSync(await download.path(), 'utf-8')).toContain(holds);
    }

    // Findings: the containers have no technology, and link to their pages.
    await page.getByTestId('model-tab-findings').click();
    const group = page.getByTestId('c4-finding-group').filter({ hasText: `Orders API ${ts}` }).filter({ hasText: 'Container' });
    await group.getByTestId('c4-finding-toggle').click();
    await expect(group.getByTestId('c4-finding').filter({ hasText: 'technology' })).toBeVisible();
    await group.getByTestId('c4-finding-edit').click();
    await expect(page).toHaveURL(new RegExp(`/model/elements/${await itemKey(request, PROJECT_NAME, 'solution-elements', api.id)}$`));
    await page.close();
  });

  test('an actor made a System in its editor is listed as one and drawn as an external system (#611)', async ({ adminContext, request }) => {
    const ts = Date.now();
    const provider = await createActor(request, PROJECT_NAME, `Payments ${ts}`, 'Takes the payments.');
    const till = await createSolutionElement(request, PROJECT_NAME, `Till ${ts}`, 'SYSTEM');
    await createModelRelationship(request, PROJECT_NAME, { type: 'SolutionElement', id: till.id },
      { type: 'Actor', id: provider.id }, 'Charges cards', 'HTTPS');

    const page = await adminContext.newPage();
    const editor = new ActorEditorPage(page);
    await page.goto(`/projects/${enc}/actors/${provider.id}`);
    await editor.expectKind('Person');
    await editor.selectKind('System');
    await editor.save();
    await page.reload();
    await editor.expectKind('System');

    await page.goto(`/projects/${enc}/actors`);
    await expect(page.getByRole('row').filter({ hasText: `Payments ${ts}` })).toContainText('System');

    await page.goto(`/projects/${enc}/model/elements/${till.id}`);
    const svg = page.getByTestId('c4-diagram').getByTestId('diagram-svg');
    await expect(svg).toContainText(`Payments ${ts}`);
    await expect(svg.locator('.node').filter({ hasText: `Payments ${ts}` })).toContainText('Software System');
    await page.close();
  });

  test("a system's page shows its own views", async ({ adminContext, request }) => {
    const ts = Date.now();
    const visitor = await createActor(request, PROJECT_NAME, `Visitor ${ts}`);
    const blog = await createSolutionElement(request, PROJECT_NAME, `Blog ${ts}`, 'SYSTEM');
    await createModelRelationship(request, PROJECT_NAME, { type: 'Actor', id: visitor.id },
      { type: 'SolutionElement', id: blog.id }, 'Reads posts', 'HTTPS');

    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/model/elements/${blog.id}`);
    const diagram = page.getByTestId('c4-diagram');
    await expect(diagram.getByTestId('diagram-svg').locator('svg')).toBeVisible();
    await expect(diagram.getByTestId('diagram-svg')).toContainText(`Visitor ${ts}`);
    // No containers, so only the context view, and no picker.
    await expect(page.getByTestId('c4-view-select')).toHaveCount(0);
    await page.close();
  });
});
