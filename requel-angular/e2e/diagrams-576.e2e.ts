import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  createProject, deleteProject, createActor, createUseCase, createScenario, setScenarioSteps,
  setPrimaryScenarioOnUseCase, addScenarioToUseCase,
} from './fixtures/api-helper';

// #576: the UML diagrams from #575 drawn in the app with Mermaid: the use case editor's Diagrams
// section (Activity and Sequence) and the Use Cases list's Diagram view, each with a PlantUML
// download.

const PROJECT_NAME = `e2e-diagrams-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Diagrams #576 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

async function openDiagrams(page: Page, useCaseId: number): Promise<void> {
  await Promise.all([
    page.waitForResponse(r => new RegExp(`/use-cases/${useCaseId}$`).test(r.url()) && r.status() === 200),
    page.goto(`/projects/${enc}/use-cases/${useCaseId}`),
  ]);
  await Promise.all([
    page.waitForResponse(r => r.url().includes(`/use-cases/${useCaseId}/diagrams/activity`) && r.status() === 200),
    page.getByTestId('use-case-diagrams-toggle').click(),
  ]);
}

test.describe('UML diagrams in the app (#576)', () => {

  test('a use case with step roles draws activity and sequence diagrams and downloads PlantUML', async ({ adminContext, request }) => {
    const ts = Date.now();
    await createActor(request, PROJECT_NAME, `Clerk ${ts}`);
    const primary = await createScenario(request, PROJECT_NAME, `Check in ${ts}`);
    await setScenarioSteps(request, primary, [
      { name: `scans the ticket ${ts}`, actorRole: 'PRIMARY_ACTOR' },
      { name: `prints the boarding pass ${ts}`, actorRole: 'SYSTEM' },
      `Clerk ${ts} hands over the pass`,
    ]);
    const alternate = await createScenario(request, PROJECT_NAME, `Ticket not found ${ts}`, 'Alternative');
    await setScenarioSteps(request, alternate, [{ name: `shows an error ${ts}`, actorRole: 'SYSTEM' }]);
    const uc = await createUseCase(request, PROJECT_NAME, `Check in a passenger ${ts}`, '', `Passenger ${ts}`);
    await setPrimaryScenarioOnUseCase(request, PROJECT_NAME, uc.id, primary.id);
    await addScenarioToUseCase(request, PROJECT_NAME, uc.id, alternate.id);

    const page = await adminContext.newPage();
    await openDiagrams(page, uc.id);

    const activity = page.getByTestId('use-case-diagram-activity');
    await expect(activity.getByTestId('diagram-svg').locator('svg')).toBeVisible();
    await expect(activity.getByTestId('diagram-error')).toHaveCount(0);

    await Promise.all([
      page.waitForResponse(r => r.url().includes(`/use-cases/${uc.id}/diagrams/sequence`) && r.status() === 200),
      page.getByTestId('use-case-diagram-tab-sequence').click(),
    ]);
    const sequence = page.getByTestId('use-case-diagram-sequence');
    await expect(sequence.getByTestId('diagram-svg').locator('svg')).toBeVisible();
    await expect(sequence.getByTestId('diagram-svg')).toContainText(`Passenger ${ts}`);

    // The source is the Mermaid text the server generated.
    await sequence.getByTestId('diagram-toggle-source').click();
    await expect(sequence.getByTestId('diagram-source')).toContainText('sequenceDiagram');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      sequence.getByTestId('diagram-download-plantuml').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/-sequence\.puml$/);
    const puml = readFileSync(await download.path(), 'utf-8');
    expect(puml.startsWith('@startuml'), puml).toBe(true);

    // The additional scenario can be picked instead of the primary.
    await page.getByTestId('use-case-diagram-scenario').click();
    await Promise.all([
      page.waitForResponse(r => r.url().includes(`/use-cases/${uc.id}/diagrams/sequence`)
        && r.url().includes(`scenarioId=${alternate.id}`) && r.status() === 200),
      page.getByRole('option', { name: `Ticket not found ${ts}` }).click(),
    ]);
    await expect(sequence.getByTestId('diagram-svg').locator('svg')).toBeVisible();
    await expect(sequence.getByTestId('diagram-svg')).toContainText(`shows an error ${ts}`);

    await page.close();
  });

  test('a use case without step roles draws its activity diagram', async ({ adminContext, request }) => {
    const ts = Date.now();
    const scenario = await createScenario(request, PROJECT_NAME, `Plain ${ts}`);
    await setScenarioSteps(request, scenario, [`Customer ${ts} picks an item`, `System ${ts} adds it to the cart`]);
    const uc = await createUseCase(request, PROJECT_NAME, `Fill a cart ${ts}`, '', `Customer ${ts}`);
    await setPrimaryScenarioOnUseCase(request, PROJECT_NAME, uc.id, scenario.id);

    const page = await adminContext.newPage();
    await openDiagrams(page, uc.id);
    const activity = page.getByTestId('use-case-diagram-activity');
    await expect(activity.getByTestId('diagram-svg').locator('svg')).toBeVisible();
    await expect(activity.getByTestId('diagram-svg')).toContainText(`picks an item`);
    await expect(page.getByTestId('use-case-diagram-scenario')).toHaveCount(0);
    await page.close();
  });

  test('the Use Cases list shows the project use case diagram in its Diagram view', async ({ adminContext, request }) => {
    const ts = Date.now();
    await createUseCase(request, PROJECT_NAME, `Browse the catalog ${ts}`, '', `Shopper ${ts}`);

    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/use-cases`);
    await expect(page.getByTestId('data-table-search')).toBeVisible();
    await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${enc}/diagrams/usecases`) && r.status() === 200),
      page.getByTestId('use-case-list-view').getByText('Diagram', { exact: true }).click(),
    ]);
    await expect(page).toHaveURL(/[?&]view=diagram/);
    const diagram = page.getByTestId('use-case-list-diagram');
    await expect(diagram.getByTestId('diagram-svg').locator('svg')).toBeVisible();
    await expect(diagram.getByTestId('diagram-svg')).toContainText(`Browse the catalog ${ts}`);
    await expect(page.getByTestId('data-table-search')).toHaveCount(0);

    // The view survives a reload.
    await page.reload();
    await expect(page.getByTestId('use-case-list-diagram').getByTestId('diagram-svg').locator('svg')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('use-case-list-diagram').getByTestId('diagram-download-plantuml').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/-usecases\.puml$/);
    expect(readFileSync(await download.path(), 'utf-8').startsWith('@startuml')).toBe(true);

    await page.getByTestId('use-case-list-view').getByText('Table', { exact: true }).click();
    await expect(page.getByTestId('data-table-search')).toBeVisible();
    await expect(page).not.toHaveURL(/view=diagram/);
    await page.close();
  });
});
