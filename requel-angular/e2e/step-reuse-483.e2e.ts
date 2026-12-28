import { test, expect } from './fixtures/auth';
import { createProject, deleteProject, createScenario, setScenarioSteps } from './fixtures/api-helper';
import { ScenarioEditorPage } from './pages/ScenarioEditorPage';

// #483: Add step offers the project's steps, and reusing one links it instead of adding a new step. A new
// step named like an existing one is refused in the page's own words, with that step to reuse (#628).

const PROJECT_NAME = `e2e-step-reuse-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Step reuse #483 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Reusing a step (#483)', () => {

  test('reusing a step links it, and its page lists both scenarios', async ({ adminContext, request }) => {
    const ts = Date.now();
    const stepName = `Member downloads the receipt ${ts}`;
    const first = await createScenario(request, PROJECT_NAME, `e2e-reuse-first-${ts}`);
    const [stepId] = await setScenarioSteps(request, first, [stepName]);
    const second = await createScenario(request, PROJECT_NAME, `e2e-reuse-second-${ts}`);

    const page = await adminContext.newPage();
    await Promise.all([
      page.waitForResponse(r => /\/scenarios\/\d+$/.test(r.url()) && r.status() === 200),
      page.goto(`/projects/${enc}/scenarios/${second.id}`),
    ]);

    const editor = new ScenarioEditorPage(page);
    await editor.openAddStep();
    await editor.addStepDialog().getByTestId('add-step-search').fill('DOWNLOADS the rec');
    const found = editor.addStepDialog().getByTestId('add-step-option').filter({ hasText: stepName });
    await expect(found).toContainText(`Used in ${first.name}`);
    await editor.reuseInDialog(stepName);
    await editor.expectStepName(0, stepName);
    await editor.save();

    await page.goto(`/projects/${enc}/steps/${stepId}`);
    await expect(page.getByTestId('step-used-in-row')).toHaveCount(2);
  });

  test('a new step named like an existing one gets the page\'s message', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/EditScenario');
    const ts = Date.now();
    const stepName = `Member signs the slip ${ts}`;
    const first = await createScenario(request, PROJECT_NAME, `e2e-taken-first-${ts}`);
    await setScenarioSteps(request, first, [stepName]);
    const second = await createScenario(request, PROJECT_NAME, `e2e-taken-second-${ts}`);

    const page = await adminContext.newPage();
    await Promise.all([
      page.waitForResponse(r => /\/scenarios\/\d+$/.test(r.url()) && r.status() === 200),
      page.goto(`/projects/${enc}/scenarios/${second.id}`),
    ]);

    const editor = new ScenarioEditorPage(page);
    await editor.openAddStep();
    await editor.chooseAddMode('Write new');
    await editor.addStepDialog().getByTestId('step-form-name').fill(stepName.toUpperCase());
    const taken = editor.addStepDialog().getByTestId('add-step-taken');
    await expect(taken).toContainText(`Another step in this project is already named '${stepName}'`);
    await editor.addStepDialog().getByTestId('add-step-add').click();
    await expect(editor.addStepDialog()).toBeVisible();
    await editor.addStepDialog().getByTestId('add-step-reuse-taken').click();
    await editor.expectSteps([stepName]);

    // Taken by someone else after this page read the names: the server refuses it.
    const late = `Member keeps the slip ${ts}`;
    await editor.addStep(late);
    await setScenarioSteps(request, await createScenario(request, PROJECT_NAME, `e2e-taken-third-${ts}`), [late]);
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditScenario') && r.status() === 409),
      page.getByTestId('scenario-save').click(),
    ]);
    await expect(page.getByTestId('scenario-error')).toContainText(`Another step in this project is already named '${late}'`);
    await expect(page.getByTestId('scenario-error')).not.toContainText('stepId');
  });
});
