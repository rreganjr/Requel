import type { Locator, Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  addUserStakeholder, createActor, createModelRelationship, createProject, createSolutionElement, createUseCase, deleteProject,
  itemKey,
} from './fixtures/api-helper';

// #621: the Model page around its C4 diagram, over the approved mockups' Storefront: an item selected in
// the diagram stays selected on every tab and through its editor, a line opens its relationship, and what no
// diagram shows says why. Mermaid runs for real here, so this also holds it to the markers in strict mode.

const PROJECT_NAME = `e2e-model-page-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const model = `/projects/${enc}/model`;
/** Markup and quotes in a name have to show as typed, and never run. */
const ODD = 'Search <img src=x onerror=alert(1)> "beta"; #2';
const keys = { store: '', web: '', api: '', uses: '' };

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Model page #621 e2e project');
  const visitor = await createActor(request, PROJECT_NAME, 'Visitor', 'Browses the site.');
  const checkOut = await createUseCase(request, PROJECT_NAME, 'Check out', '', 'Visitor');
  const store = await createSolutionElement(request, PROJECT_NAME, 'Storefront', 'SYSTEM');
  const api = await createSolutionElement(request, PROJECT_NAME, 'API', 'CONTAINER', store.id);
  const web = await createSolutionElement(request, PROJECT_NAME, 'Web App', 'CONTAINER', store.id);
  await createSolutionElement(request, PROJECT_NAME, 'Cart Controller', 'COMPONENT', web.id);
  const search = await createSolutionElement(request, PROJECT_NAME, ODD, 'CONTAINER', store.id);
  await createSolutionElement(request, PROJECT_NAME, 'Payment Gateway', 'SYSTEM');
  const element = (e: { id: number }) => ({ type: 'SolutionElement' as const, id: e.id });
  const uses = await createModelRelationship(request, PROJECT_NAME, { type: 'Actor', id: visitor.id }, element(web), '', '', [checkOut.id]);
  await createModelRelationship(request, PROJECT_NAME, element(web), element(api), 'Places orders', 'HTTPS');
  await createModelRelationship(request, PROJECT_NAME, element(web), element(search), 'Looks things up');
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
  keys.store = await itemKey(request, PROJECT_NAME, 'solution-elements', store.id);
  keys.web = await itemKey(request, PROJECT_NAME, 'solution-elements', web.id);
  keys.api = await itemKey(request, PROJECT_NAME, 'solution-elements', api.id);
  keys.uses = await itemKey(request, PROJECT_NAME, 'relationships', uses.id);
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

/** A part of the drawing, by the name a screen reader gives it. */
const part = (page: Page, name: string | RegExp): Locator => page.getByTestId('c4-drawing').getByRole('button', { name });
const containers = () => `${model}?system=${keys.store}&view=container`;
const selection = (page: Page) => page.getByTestId('model-selection-name');

test.describe('The Model page around its diagram (#621)', () => {

  test('an item selected in the diagram stays selected on every tab, through its editor and Back', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(containers());
    await part(page, 'Web App, Container').click();
    await expect(selection(page)).toHaveText('Web App');
    await expect(part(page, 'Web App, Container')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.p-tree-node-selected')).toHaveText('Web App');

    // Its two findings, together, with one way to fix them.
    await page.getByTestId('model-selection-findings').click();
    const group = page.locator(`[data-testid="c4-finding-group"][data-item="${keys.web}"]`);
    await expect(group.getByTestId('c4-finding')).toHaveCount(2);
    await expect(page.getByTestId('c4-finding')).toHaveCount(2);
    // The link that was followed is gone; the focus is at what it led to.
    await expect(group.getByTestId('c4-finding-toggle')).toBeFocused();
    await group.getByTestId('c4-finding-edit').click();
    await expect(page).toHaveURL(new RegExp(`/model/elements/${keys.web}$`));

    // Fixing one shows when the editor goes back, on the same tab and item.
    await page.getByTestId('element-text').fill('What the visitor uses.');
    await page.getByTestId('element-save').click();
    await expect(page.getByText('Container saved.')).toBeVisible();
    await page.getByTestId('element-back').click();
    await expect(page).toHaveURL(new RegExp(`/model\\?.*tab=findings.*item=${keys.web}`));
    await expect(group.getByTestId('c4-finding')).toHaveCount(1);

    await page.getByTestId('model-tab-elements').click();
    await expect(page.getByTestId('model-inspector-name')).toHaveText('Web App');
    await expect(page.getByTestId('model-inspector-text')).toHaveText('What the visitor uses.');
    await expect(page.getByTestId('model-inspector-technology')).toHaveText('Missing technology');
    await page.reload();
    await expect(page.getByTestId('model-inspector-name')).toHaveText('Web App');
    await page.goBack();
    await expect(page.getByTestId('model-tab-findings')).toHaveAttribute('aria-current', 'page');
    await page.close();
  });

  test('a line opens its relationship and the use case it realizes', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`${model}?system=${keys.store}&view=context`);
    // One relationship crosses into the system, so the implied line is that one's.
    await part(page, 'Relationship: Visitor → Web App').focus();
    await page.keyboard.press('Enter');
    await expect(selection(page)).toHaveText('Visitor → Web App');
    await page.getByTestId('model-selection-details').click();
    const row = page.getByTestId('model-relationship-row').filter({ has: page.locator('a[aria-current="true"]') });
    await expect(row).toContainText('Check out');
    await row.getByRole('link', { name: 'Visitor → Web App', exact: true }).click();
    await expect(page.getByTestId('relationship-use-case-row')).toContainText('Check out');
    await page.getByTestId('relationship-back').click();
    await expect(row).toContainText('Visitor → Web App');
    await page.close();
  });

  test('two relationships behind one line leave it without an item', async ({ adminContext, request }) => {
    const ts = Date.now();
    const buyer = await createActor(request, PROJECT_NAME, `Buyer ${ts}`);
    const shop = await createSolutionElement(request, PROJECT_NAME, `Shop ${ts}`, 'SYSTEM');
    for (const [name, does] of [['Till', 'Pays'], ['Shelf', 'Browses']]) {
      const inside = await createSolutionElement(request, PROJECT_NAME, `${name} ${ts}`, 'CONTAINER', shop.id);
      await createModelRelationship(request, PROJECT_NAME, { type: 'Actor', id: buyer.id }, { type: 'SolutionElement', id: inside.id }, does);
    }
    const page = await adminContext.newPage();
    await page.goto(`${model}?system=${await itemKey(request, PROJECT_NAME, 'solution-elements', shop.id)}&view=context`);
    await expect(page.getByTestId('c4-drawing')).toContainText('and 1 more');
    await expect(part(page, `Buyer ${ts}, Person`)).toBeVisible();
    await expect(part(page, /^Relationship: /)).toHaveCount(0);
    // Each is still found, and has its own line where both ends are drawn.
    await page.getByTestId('c4-view-select').click();
    await page.getByRole('option', { name: 'Containers' }).click();
    await expect(part(page, /^Relationship: Buyer/)).toHaveCount(2);
    await page.close();
  });

  test('says why something is not in a diagram, and an external system is reached through its editor', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(containers());
    const node = (name: string) => page.getByTestId('model-tree-node').filter({ hasText: name });
    await node('Cart Controller').click();
    await expect(page.getByTestId('model-selection-elsewhere')).toContainText("Components aren't drawn");
    await expect(page.getByTestId('model-show-in-diagram')).toHaveCount(0);

    await node('Payment Gateway').click();
    await page.getByTestId('model-selection-edit').click();
    await page.getByTestId('element-external').locator('input').check();
    await page.getByTestId('element-save').click();
    await expect(page.getByText('System saved.')).toBeVisible();
    await page.getByTestId('element-back').click();
    await expect(selection(page)).toHaveText('Payment Gateway');
    await expect(node('Payment Gateway')).toContainText('External');
    await expect(page.getByTestId('model-selection-elsewhere')).toContainText('nothing in a system this project builds');

    // An item on another diagram: Show in diagram goes to it.
    await page.goto(`${model}?system=${keys.store}&view=context`);
    await node('API').click();
    await page.getByTestId('model-show-in-diagram').click();
    await expect(part(page, 'API, Container')).toHaveAttribute('aria-pressed', 'true');
    await expect(part(page, 'API, Container')).toBeFocused();

    // An actor opens on its own page, which comes back here too.
    await part(page, 'Visitor, Person').click();
    await page.getByTestId('model-selection-edit').click();
    await expect(page).toHaveURL(/\/actors\/AC-\w{6}$/);
    await page.getByTestId('actor-back').click();
    await expect(selection(page)).toHaveText('Visitor');
    await page.close();
  });

  test('names show as typed and never run, and the source is there to read', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    let dialogs = 0;
    page.on('dialog', d => { dialogs++; void d.dismiss(); });
    await page.goto(containers());
    await part(page, `${ODD}, Container`).click();
    await expect(selection(page)).toHaveText(ODD);
    await expect(page.getByTestId('c4-drawing').locator('img')).toHaveCount(0);
    await page.getByTestId('diagram-toggle-source').click();
    await expect(page.getByTestId('diagram-source')).toContainText('graph LR');
    expect(dialogs).toBe(0);
    await page.close();
  });

  test('zooms and fits, and follows the theme without losing the selection', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${containers()}&item=${keys.api}`);
    const [level, svg, viewport] = [page.getByTestId('c4-zoom-level'), page.getByTestId('c4-drawing').locator('svg'), page.getByTestId('c4-viewport')];
    await expect(svg).toBeVisible();
    const fitted = await level.textContent();
    const inside = async () => {
      const [drawing, box] = [(await svg.boundingBox())!, (await viewport.boundingBox())!];
      return drawing.width <= box.width && drawing.height <= box.height;
    };
    expect(await inside()).toBe(true);
    for (let i = 0; i < 6; i++) await page.getByTestId('c4-zoom-in').click();
    await expect(level).not.toHaveText(fitted!);
    expect(await inside()).toBe(false);
    await page.getByTestId('c4-zoom-fit').click();
    await expect(level).toHaveText(fitted!);

    const fill = () => part(page, 'Web App, Container').locator('rect').first().evaluate(r => getComputedStyle(r).fill);
    const light = await fill();
    await page.evaluate(() => document.documentElement.classList.add('rq-dark'));
    expect(await fill()).not.toBe(light);
    await expect(part(page, 'API, Container')).toHaveAttribute('aria-pressed', 'true');
    await page.close();
  });

  test('moves an element from its details, and the diagram follows', async ({ adminContext, request }) => {
    const ts = Date.now();
    const from = await createSolutionElement(request, PROJECT_NAME, `Depot ${ts}`, 'SYSTEM');
    const to = await createSolutionElement(request, PROJECT_NAME, `Yard ${ts}`, 'SYSTEM');
    const crane = await createSolutionElement(request, PROJECT_NAME, `Crane ${ts}`, 'CONTAINER', from.id);
    const page = await adminContext.newPage();
    await page.goto(`${model}?tab=elements&item=${await itemKey(request, PROJECT_NAME, 'solution-elements', crane.id)}`);
    await expect(page.getByTestId('model-inspector-place')).toContainText(`Depot ${ts}`);
    await page.getByTestId('element-move').click();
    await page.getByTestId('element-move-select').click();
    await page.getByRole('option', { name: `Yard ${ts} (System)` }).click();
    await page.getByTestId('element-move-confirm').click();
    await expect(page.getByTestId('model-inspector-place')).toContainText(`Yard ${ts}`);
    await page.getByTestId('model-show-in-diagram').click();
    await expect(page).toHaveURL(new RegExp(`system=${await itemKey(request, PROJECT_NAME, 'solution-elements', to.id)}`));
    await expect(part(page, `Crane ${ts}, Container`)).toHaveAttribute('aria-pressed', 'true');
    await page.close();
  });

  test('someone who cannot edit reads all of it, without the actions', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await page.goto(`${containers()}&item=${keys.web}`);
    await expect(selection(page)).toHaveText('Web App');
    await expect(page.getByTestId('model-selection-edit')).toHaveText('Open element');
    await page.getByTestId('model-tab-elements').click();
    await expect(page.getByTestId('model-inspector-name')).toHaveText('Web App');
    for (const id of ['model-add', 'model-propose', 'model-add-child', 'model-inspector-new-relationship', 'element-move']) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }
    await page.close();
  });

  test('a narrow window: the elements fold away, details take their place, and nothing runs off the side', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(containers());
    await expect(part(page, 'Web App, Container')).toBeVisible();
    await expect(page.getByTestId('model-tree')).toBeHidden();
    await page.getByTestId('model-tree-toggle').click();
    await page.getByTestId('model-tree-node').filter({ hasText: 'Web App' }).click();
    await expect(selection(page)).toHaveText('Web App');

    await page.getByTestId('model-tab-elements').click();
    await expect(page.getByTestId('model-tree')).toBeHidden();
    await page.getByTestId('model-back-to-elements').click();
    await page.getByTestId('model-tree-node').filter({ hasText: 'API' }).click();
    await expect(page.getByTestId('model-inspector-name')).toHaveText('API');
    await expect(page.getByTestId('model-back-to-elements')).toBeFocused();
    for (const [tab, shown] of [
      ['diagram', page.getByTestId('c4-drawing').locator('svg')], ['elements', page.getByTestId('model-inspector-name')],
      ['relationships', page.getByTestId('model-relationship-row').first()], ['findings', page.getByTestId('c4-finding').first()],
    ] as const) {
      await page.getByTestId(`model-tab-${tab}`).click();
      await expect(shown).toBeVisible();
      const over = await page.locator('#main-content').evaluate(main => main.scrollWidth - main.clientWidth);
      expect(over, tab).toBeLessThanOrEqual(0);
    }
    await page.close();
  });
});
