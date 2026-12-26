import { test, expect } from './fixtures/auth';
import { listUrl } from './pages/BaseListPage';
import { createProject, deleteProject, createScenario, deleteScenario, getScenarioVersion, ScenarioFixture, itemIdFromUrl } from './fixtures/api-helper';
import { ScenarioListPage, ScenarioEditorPage } from './pages/ScenarioEditorPage';
import { reloadAndWaitForGet } from './helpers/navigation';

const PROJECT_NAME = `e2e-scenarios-${Date.now()}`;
let scenarioToCleanup: ScenarioFixture | null = null;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Scenarios E2E test project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.afterEach(async ({ request }) => {
  if (scenarioToCleanup) {
    try {
      const version = await getScenarioVersion(request, scenarioToCleanup);
      await deleteScenario(request, { ...scenarioToCleanup, version });
    } catch {
      // may already be deleted by the test
    }
    scenarioToCleanup = null;
  }
});

test.describe('Scenario management', () => {

  test('create scenario → appears in scenario list', async ({ adminContext, request }) => {
    const scenarioName = `e2e-scenario-create-${Date.now()}`;
    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickNewScenario();

    await editorPage.fillName(scenarioName);
    await editorPage.selectType('Primary');
    await editorPage.save();

    await page.waitForURL(/\/scenarios\/[A-Z]{2}-\w{6}/);

    scenarioToCleanup = { id: await itemIdFromUrl(request, page.url()), version: 0, name: scenarioName, projectName: PROJECT_NAME };

    await listPage.goto(PROJECT_NAME);
    await listPage.expectScenarioInTable(scenarioName);

    await page.close();
  });

  test('rename scenario → name persists after save and reload', async ({ adminContext, request }) => {
    const originalName = `e2e-scenario-rename-${Date.now()}`;
    const newName = `${originalName}-renamed`;
    const scenario = await createScenario(request, PROJECT_NAME, originalName);
    scenarioToCleanup = { ...scenario, name: newName };

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(originalName);

    await editorPage.fillName(newName);
    await editorPage.save();

    await reloadAndWaitForGet(page, r => /\/scenarios\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectNameValue(newName);

    await page.close();
  });

  test('change scenario type → persists after save and reload', async ({ adminContext, request }) => {
    const scenarioName = `e2e-scenario-type-${Date.now()}`;
    const scenario = await createScenario(request, PROJECT_NAME, scenarioName, 'Primary');
    scenarioToCleanup = scenario;

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(scenarioName);

    await editorPage.selectType('Alternative');
    await editorPage.save();

    await reloadAndWaitForGet(page, r => /\/scenarios\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectTypeValue('Alternative');

    await page.close();
  });

  test('delete scenario → removed from list', async ({ adminContext, request }) => {
    const scenarioName = `e2e-scenario-delete-${Date.now()}`;
    await createScenario(request, PROJECT_NAME, scenarioName);
    scenarioToCleanup = null;

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(scenarioName);

    await editorPage.delete();

    await page.waitForURL(listUrl(PROJECT_NAME, 'scenarios'));
    await listPage.goto(PROJECT_NAME);
    await listPage.expectScenarioNotInTable(scenarioName);

    await page.close();
  });

});

test.describe('Scenario steps', () => {

  test('add step → name persists after save and reload', async ({ adminContext, request }) => {
    const scenarioName = `e2e-scenario-step-add-${Date.now()}`;
    const scenario = await createScenario(request, PROJECT_NAME, scenarioName);
    scenarioToCleanup = scenario;

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(scenarioName);

    await editorPage.addStep('The user opens the application');
    await editorPage.save();

    await reloadAndWaitForGet(page, r => /\/scenarios\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectStepCount(1);
    await editorPage.expectStepName(0, 'The user opens the application');

    await page.close();
  });

  test('edit step in its dialog → name and notes persist after save and reload', async ({ adminContext, request }) => {
    const scenarioName = `e2e-scenario-step-popup-${Date.now()}`;
    const scenario = await createScenario(request, PROJECT_NAME, scenarioName);
    scenarioToCleanup = scenario;

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(scenarioName);

    // #628: a step that only this scenario uses is edited here, before its first save and after.
    await editorPage.addStep('Initial step name');
    await editorPage.editStepName(0, 'Updated step name');
    await editorPage.save();
    await editorPage.openStepEdit(0);
    await editorPage.editStepDialog().getByTestId('step-form-text').fill('Some step notes');
    await editorPage.applyStepEdit();
    await editorPage.save();

    await reloadAndWaitForGet(page, r => /\/scenarios\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectStepCount(1);
    await editorPage.expectStepName(0, 'Updated step name');
    await editorPage.openStepEdit(0);
    await expect(editorPage.editStepDialog().getByTestId('step-form-text')).toHaveValue('Some step notes');

    await page.close();
  });

  test('delete step → gone after save and reload', async ({ adminContext, request }) => {
    const scenarioName = `e2e-scenario-step-del-${Date.now()}`;
    const scenario = await createScenario(request, PROJECT_NAME, scenarioName);
    scenarioToCleanup = scenario;

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(scenarioName);

    // Add and save a step first
    await editorPage.addStep('Step to delete');
    await editorPage.save();

    await editorPage.expectStepCount(1);

    // Remove the step then save
    await editorPage.removeStep(0);
    await editorPage.save();

    await reloadAndWaitForGet(page, r => /\/scenarios\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectStepCount(0);

    await page.close();
  });

  test('add sub-scenario via selector dialog: pick existing → step appears as scenario link', async ({ adminContext, request }) => {
    // Sub-scenario flow boosts coverage on the otherwise-cold scenario-selector-dialog.ts:
    // dialog open, table render, search filter, row click, onSelect → emits ref → editor
    // appends a step with isScenario=true. Two scenarios are needed: the parent (whose
    // editor we drive) and the sub-scenario candidate (the row we click).
    const parentName = `e2e-scenario-sub-pick-parent-${Date.now()}`;
    const subName = `e2e-scenario-sub-pick-child-${Date.now()}`;
    const parent = await createScenario(request, PROJECT_NAME, parentName);
    const sub = await createScenario(request, PROJECT_NAME, subName);
    scenarioToCleanup = parent; // sub gets cleaned up via the project teardown

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(parentName);

    await editorPage.clickAddSubScenario();
    await editorPage.expectSelectorDialogOpen();
    await editorPage.pickScenarioInDialog(subName);
    await editorPage.expectSelectorDialogClosed();

    // The step list now has the picked scenario at the bottom, as a link to its page.
    // Save and reload to verify that it persists.
    await editorPage.expectStepCount(1);
    await editorPage.expectSubScenarioStepLink(0, subName);
    await editorPage.save();

    await reloadAndWaitForGet(page, r => /\/scenarios\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectStepCount(1);
    await editorPage.expectSubScenarioStepLink(0, subName);

    // Manual cleanup: the sub-scenario fixture isn't tracked in scenarioToCleanup
    // and would otherwise leak inside this PROJECT_NAME, but afterAll deletes
    // the whole project so we leave it.
    void sub;

    await page.close();
  });

  test('add sub-scenario via selector dialog: inline Create & Add appends new scenario as step', async ({ adminContext, request }) => {
    // Drives the showCreateForm = true branch + onCreateAndAdd() success path
    // in scenario-selector-dialog.ts. The dialog dispatches an EditScenario
    // command from inside itself via CommandService, then emits the new scenario
    // back to the parent editor as a step.
    const parentName = `e2e-scenario-sub-create-parent-${Date.now()}`;
    const inlineName = `e2e-scenario-sub-create-inline-${Date.now()}`;
    const parent = await createScenario(request, PROJECT_NAME, parentName);
    scenarioToCleanup = parent;

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(parentName);

    await editorPage.clickAddSubScenario();
    await editorPage.expectSelectorDialogOpen();
    await editorPage.openNewScenarioFormInDialog();
    await editorPage.fillNewScenarioName(inlineName);
    await editorPage.clickCreateAndAddInDialog();
    await editorPage.expectSelectorDialogClosed();

    // The newly-created scenario was appended as a sub-scenario: a link to its page.
    await editorPage.expectStepCount(1);
    await editorPage.expectSubScenarioStepLink(0, inlineName);

    // Save the parent so the step persists, then reload to assert.
    await editorPage.save();
    await reloadAndWaitForGet(page, r => /\/scenarios\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectStepCount(1);
    await editorPage.expectSubScenarioStepLink(0, inlineName);

    await page.close();
  });

  test('add sub-scenario via selector dialog: Escape cancels and adds nothing', async ({ adminContext, request }) => {
    // Opens the dialog and dismisses it via Escape (Optimus UI fires (onHide) → the
    // component's onHide() emits closed). Verifies that no step was appended,
    // covering the no-op exit path.
    const parentName = `e2e-scenario-sub-cancel-${Date.now()}`;
    const parent = await createScenario(request, PROJECT_NAME, parentName);
    scenarioToCleanup = parent;

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(parentName);

    await editorPage.clickAddSubScenario();
    await editorPage.expectSelectorDialogOpen();
    await editorPage.cancelSelectorDialog();

    // No step was added — the parent stays empty.
    await editorPage.expectStepCount(0);

    await page.close();
  });

  test('step order change persists after save and reload', async ({ adminContext, request }) => {
    // Dragging with the mouse is in scenario-steps-143.e2e.ts; this is the keyboard, then a change of the
    // list itself: the first step goes and another comes last.
    const scenarioName = `e2e-scenario-step-reorder-${Date.now()}`;
    const scenario = await createScenario(request, PROJECT_NAME, scenarioName);
    scenarioToCleanup = scenario;

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(scenarioName);

    await editorPage.addStep('Step Alpha');
    await editorPage.addStep('Step Beta');
    await editorPage.addStep('Step Gamma');
    await editorPage.save();

    await editorPage.moveStepWithKeys(2, 0);
    await editorPage.expectSteps(['Step Gamma', 'Step Alpha', 'Step Beta']);
    await editorPage.save();
    await reloadAndWaitForGet(page, r => /\/scenarios\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectSteps(['Step Gamma', 'Step Alpha', 'Step Beta']);

    await editorPage.removeStep(0);
    await editorPage.addStep('Step Delta');
    await editorPage.save();

    await reloadAndWaitForGet(page, r => /\/scenarios\/[A-Z]{2}-\w{6}$/.test(r.url()));
    await editorPage.expectSteps(['Step Alpha', 'Step Beta', 'Step Delta']);

    await page.close();
  });

});

// #316: the server reads null as "leave it as it is", so clearing sends ''. Guarding scenario
// text without this would have broken clearing it.
test.describe('Clearing the description (#316)', () => {
  test('clear scenario description → stays empty after save and reload', async ({ adminContext, request }) => {
    const scenarioName = `e2e-scenario-clear-${Date.now()}`;
    const scenario = await createScenario(request, PROJECT_NAME, scenarioName, 'Primary',
      'Description that will be cleared');
    scenarioToCleanup = scenario;

    const page = await adminContext.newPage();
    const listPage = new ScenarioListPage(page);
    const editorPage = new ScenarioEditorPage(page);

    await listPage.goto(PROJECT_NAME);
    await listPage.clickScenario(scenarioName);
    await editorPage.expectNameValue(scenarioName);
    await expect(page.locator('#text')).toHaveValue('Description that will be cleared');

    await editorPage.fillText('');
    await editorPage.save();

    await reloadAndWaitForGet(page, r => /\/scenarios\/[A-Z]{2}-\w{6}$/.test(r.url()));
    // The name check waits for the form to populate, so the empty check can't pass early.
    await editorPage.expectNameValue(scenarioName);
    await expect(page.locator('#text')).toHaveValue('');

    await page.close();
  });
});
