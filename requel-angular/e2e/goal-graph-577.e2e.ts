import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures/auth';
import { createProject, deleteProject, createGoal, createGoalRelation, tagGoal } from './fixtures/api-helper';
import { GoalEditorPage } from './pages/GoalEditorPage';

// #577: the goal graph, on the Goals list's Graph view (every goal) and on a goal's Related goals tab
// (#627: the goal and its neighbours, 1 to 3 relations out).

const PROJECT_NAME = `e2e-goal-graph-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const ts = Date.now();
const SECURE = `Secure and trustworthy ${ts}`;
const HTTPS = `Served over HTTPS ${ts}`;
const HASHES = `Store only password hashes ${ts}`;
const FAST = `Fast pages ${ts}`;
const MEDIA = `Rich media on every page ${ts}`;
let httpsId = 0;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Goal graph #577 e2e project');
  await createGoal(request, PROJECT_NAME, SECURE);
  httpsId = (await createGoal(request, PROJECT_NAME, HTTPS)).id;
  await createGoal(request, PROJECT_NAME, HASHES);
  await createGoal(request, PROJECT_NAME, FAST);
  await createGoal(request, PROJECT_NAME, MEDIA);
  await createGoalRelation(request, PROJECT_NAME, HTTPS, SECURE, 'Refines');
  await createGoalRelation(request, PROJECT_NAME, HASHES, SECURE, 'Refines');
  await createGoalRelation(request, PROJECT_NAME, MEDIA, FAST, 'Conflicts');
  await tagGoal(request, PROJECT_NAME, httpsId, 'constraint');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Goal graph (#577)', () => {

  test('the Goals list Graph view draws every goal, refining goals beneath, conflicts apart', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/goals`);
    await expect(page.getByTestId('data-table-search')).toBeVisible();
    await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${enc}/diagrams/goals`) && r.status() === 200),
      page.getByTestId('goal-list-view').getByText('Graph', { exact: true }).click(),
    ]);
    await expect(page).toHaveURL(/[?&]view=graph/);
    const graph = page.getByTestId('goal-list-graph');
    const svg = graph.getByTestId('diagram-svg');
    await expect(svg.locator('svg')).toBeVisible();
    for (const name of [SECURE, HTTPS, HASHES, FAST, MEDIA]) {
      await expect(svg).toContainText(name);
    }
    await expect(svg).toContainText('«constraint»');
    await expect(svg).toContainText('conflicts');

    // A refining goal is drawn beneath the goal it refines.
    const box = async (name: string) => (await svg.locator('g.node').filter({ hasText: name }).first().boundingBox())!;
    const secure = await box(SECURE);
    expect((await box(HTTPS)).y).toBeGreaterThan(secure.y);
    expect((await box(HASHES)).y).toBeGreaterThan(secure.y);

    await graph.getByTestId('diagram-toggle-source').click();
    await expect(graph.getByTestId('diagram-source')).toContainText('flowchart BT');
    await expect(graph.getByTestId('diagram-source')).toContainText('-.-|conflicts|');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      graph.getByTestId('diagram-download-plantuml').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/-goals\.puml$/);
    const puml = readFileSync(await download.path(), 'utf-8');
    expect(puml.startsWith('@startuml'), puml).toBe(true);
    expect(puml).toContain('<<constraint>>');
    expect(puml).toContain('-[#D32F2F,dashed]-');

    await page.reload();
    await expect(page.getByTestId('goal-list-graph').getByTestId('diagram-svg').locator('svg')).toBeVisible();
    await page.getByTestId('goal-list-view').getByText('Table', { exact: true }).click();
    await expect(page.getByTestId('data-table-search')).toBeVisible();
    await page.close();
  });

  test('Related goals as a graph shows the goal, picked out, and its neighbours to the depth picked', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const editor = new GoalEditorPage(page);
    await page.goto(`/projects/${enc}/goals/${httpsId}?tab=related`);
    await editor.expectRelationType(SECURE, 'Refines');
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/diagrams/goals') && r.url().includes(`goal=${httpsId}`)
        && r.url().includes('depth=1') && r.status() === 200),
      editor.showRelatedAs('Graph'),
    ]);
    const svg = page.getByTestId('goal-graph-diagram').getByTestId('diagram-svg');
    await expect(svg.locator('svg')).toBeVisible();
    await expect(svg).toContainText(HTTPS);
    await expect(svg).toContainText(SECURE);
    await expect(svg).not.toContainText(HASHES);
    await expect(svg).not.toContainText(FAST);
    await expect(svg.locator('g.node.focus')).toHaveCount(1);
    await expect(svg.locator('g.node.focus')).toContainText(HTTPS);
    // This one is a constraint, so a hexagon. Mermaid's own colours are by the diagram's id.
    const fill = (node: string) => svg.locator(`g.node${node} > polygon, g.node${node} > rect`).first()
      .evaluate(shape => getComputedStyle(shape).fill);
    expect(await fill('.focus')).not.toBe(await fill(':not(.focus)'));

    // Two relations out reaches the other goal that refines Secure, but not the unrelated pair.
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/diagrams/goals') && r.url().includes('depth=2') && r.status() === 200),
      page.getByTestId('goal-graph-depth').getByText('2', { exact: true }).click(),
    ]);
    await expect(svg).toContainText(HASHES);
    await expect(svg).not.toContainText(FAST);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('goal-graph-diagram').getByTestId('diagram-download-plantuml').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^GO-\w{6}-goals-2\.puml$/);
    expect(readFileSync(await download.path(), 'utf-8')).toContain(HASHES);
    await page.close();
  });
});
