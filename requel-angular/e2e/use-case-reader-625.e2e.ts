import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  addScenarioToUseCase, addUserStakeholder, createActor, createProject, createScenario, createUseCase, deleteProject,
  setPrimaryScenarioOnUseCase, setScenarioSteps,
} from './fixtures/api-helper';
import { ScenarioEditorPage } from './pages/ScenarioEditorPage';
import { UseCaseEditorPage } from './pages/UseCaseEditorPage';

// #625: a use case opens on its scenarios, to read. Edit scenario and Edit step open the scenario
// editor, and Back and Save & return come back to the same scenario, view and step.

const PROJECT_NAME = `e2e-use-case-reader-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const PRIMARY = 'Tap in with a card';
const EXCEPTION = 'Card is refused';
let useCaseUrl = '';

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Use case reader #625 e2e project');
  // Someone who can see the project but not edit its use cases.
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
  await createActor(request, PROJECT_NAME, 'Rider');
  const primary = await createScenario(request, PROJECT_NAME, PRIMARY);
  await setScenarioSteps(request, primary, [
    { name: 'taps the card on the reader', actorRole: 'PRIMARY_ACTOR' }, { name: 'opens the gate', actorRole: 'SYSTEM' }]);
  const exception = await createScenario(request, PROJECT_NAME, EXCEPTION, 'Exception');
  await setScenarioSteps(request, exception, [
    { name: 'shows a red light', actorRole: 'SYSTEM' }, { name: 'asks the clerk for help', actorRole: 'PRIMARY_ACTOR' }]);
  const useCase = await createUseCase(request, PROJECT_NAME, 'Tap in', 'A rider enters the station.', 'Rider');
  await setPrimaryScenarioOnUseCase(request, PROJECT_NAME, useCase.id, primary.id);
  await addScenarioToUseCase(request, PROJECT_NAME, useCase.id, exception.id);
  useCaseUrl = `/projects/${enc}/use-cases/${useCase.id}`;
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

const steps = (page: Page) => page.getByTestId('use-case-step-name');

test.describe('Use case reader (#625)', () => {

  test('opens on the primary scenario; a selected one survives a reload and Back', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const useCase = new UseCaseEditorPage(page);
    await page.goto(useCaseUrl);
    await useCase.expectScenario(PRIMARY);
    await expect(page.getByTestId('use-case-header-actor')).toHaveText('Primary actor Rider');
    await expect(page.getByTestId('use-case-step-actor')).toHaveText(['Rider', 'The system']);
    await expect(steps(page)).toHaveText(['Taps the card on the reader', 'Opens the gate']);
    await expect(page.locator('#name')).toHaveCount(0);

    await useCase.selectScenario(EXCEPTION);
    await useCase.openTab('actors');
    await useCase.openTab('scenarios');
    await useCase.expectScenario(EXCEPTION);
    await page.reload();
    await useCase.expectScenario(EXCEPTION);

    await page.goBack();
    await page.goBack();
    await page.goBack();
    await useCase.expectScenario(PRIMARY);
    await page.close();
  });

  test('Edit step opens the editor at the step, and Save & return comes back to it and its diagram', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const useCase = new UseCaseEditorPage(page);
    const scenario = new ScenarioEditorPage(page);
    await page.goto(useCaseUrl);
    await useCase.selectScenario(EXCEPTION);
    await useCase.editStep('Shows a red light');

    const step = page.getByTestId('scenario-step-name').first();
    await expect(step).toBeFocused();
    await expect(step).toHaveText('Shows a red light');
    await scenario.editStepName(0, 'shows a red cross');
    await scenario.saveAndReturn();

    await useCase.expectScenario(EXCEPTION);
    await expect(page.getByTestId('use-case-scenario-saved')).toBeVisible();
    await expect(steps(page).first()).toHaveText('Shows a red cross');
    await expect(page.getByTestId('use-case-edit-step').first()).toBeFocused();

    await useCase.showAs('Diagram');
    await expect(page.getByTestId('use-case-diagram-activity').getByTestId('diagram-svg')).toContainText('shows a red cross');

    // From the diagram, it comes back to the diagram, drawn from what was saved.
    await useCase.editScenario();
    await scenario.editStepName(0, 'shows a red light');
    // Save alone stays; the way back is still there.
    await scenario.save();
    await expect(page.getByTestId('scenario-back-to-use-case')).toHaveText('Back to Tap in');
    await page.getByTestId('scenario-back-to-use-case').click();
    await useCase.expectScenario(EXCEPTION);
    await expect(page.getByTestId('use-case-diagram-activity').getByTestId('diagram-svg')).toContainText('shows a red light');
    await page.close();
  });

  test('Back asks about unsaved changes, and a refused save keeps them', async ({ adminContext, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/EditScenario');
    const page = await adminContext.newPage();
    const useCase = new UseCaseEditorPage(page);
    const scenario = new ScenarioEditorPage(page);
    await page.goto(useCaseUrl);
    await useCase.editStep('Taps the card on the reader');
    await scenario.editStepName(0, 'waves the card');

    await page.route('**/api/commands/EditScenario', route => route.fulfill({
      status: 409, contentType: 'application/json',
      body: JSON.stringify({ success: false, error: 'This item is being updated. Try again in a moment.', code: 'CONFLICT' }),
    }));
    await page.getByTestId('scenario-save-return').click();
    await expect(page.getByText('This item is being updated. Try again in a moment.')).toBeVisible();
    await scenario.expectStepName(0, 'Waves the card');

    page.once('dialog', dialog => dialog.dismiss());
    await page.getByTestId('scenario-back-to-use-case').click();
    await scenario.expectStepName(0, 'Waves the card');
    page.once('dialog', dialog => dialog.accept());
    await page.getByTestId('scenario-back-to-use-case').click();
    await useCase.expectScenario(PRIMARY);
    await expect(steps(page).first()).toHaveText('Taps the card on the reader');
    await page.close();
  });

  test('the form opens from Edit use case, and leaving it asks about unsaved changes', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const useCase = new UseCaseEditorPage(page);
    await page.goto(useCaseUrl);
    await useCase.edit();
    await useCase.fillDescription('Never saved');
    page.once('dialog', dialog => dialog.dismiss());
    await page.getByTestId('use-case-edit-cancel').click();
    await expect(page.locator('#text')).toHaveValue('Never saved');
    page.once('dialog', dialog => dialog.accept());
    await page.goBack();
    await expect(page.getByTestId('use-case-description')).toHaveText('A rider enters the station.');

    await useCase.openTab('actors');
    await page.getByTestId('use-case-change-primary-actor').click();
    await expect(page.locator('#useCasePrimaryActorInput')).toBeFocused();
    await page.close();
  });

  test('someone who cannot edit reads the same page, without the actions', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    const useCase = new UseCaseEditorPage(page);
    // Its form is not to be had by its address either.
    await page.goto(`${useCaseUrl}?edit=details`);
    await useCase.expectScenario(PRIMARY);
    for (const id of ['use-case-edit', 'use-case-delete', 'use-case-add-scenario', 'use-case-edit-scenario', 'use-case-edit-step']) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }
    await useCase.selectScenario(EXCEPTION);
    await useCase.showAs('Diagram');
    await expect(page.getByTestId('use-case-diagram-activity').getByTestId('diagram-svg').locator('svg')).toBeVisible();
    await useCase.openTab('actors');
    await expect(page.getByTestId('use-case-primary-actor-link')).toContainText('Rider');
    await expect(page.getByTestId('use-case-change-primary-actor')).toHaveCount(0);
    await useCase.openTab('notes');
    await page.close();
  });

  test('a shared link, the keyboard and a narrow window', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const useCase = new UseCaseEditorPage(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${useCaseUrl}?view=diagram`);
    await expect(page.getByTestId('use-case-diagram-activity').getByTestId('diagram-svg').locator('svg')).toBeVisible();
    await useCase.showAs('Steps');

    await useCase.scenarioItem(EXCEPTION).focus();
    await page.keyboard.press('Enter');
    await useCase.expectScenario(EXCEPTION);
    // The list is above the scenario, and nothing runs off the side.
    const [list, shown] = [await page.getByTestId('use-case-scenario-list').boundingBox(), await page.getByTestId('use-case-scenario').boundingBox()];
    expect(list!.y + list!.height).toBeLessThanOrEqual(shown!.y);
    expect(shown!.x + shown!.width).toBeLessThanOrEqual(390);

    await page.getByTestId('use-case-editor-tab-traceability').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('use-case-goals')).toBeVisible();
    await page.close();
  });

  test('removing a scenario says so and shows the primary one; one saved is not announced again on a reload', async ({ adminContext, request }) => {
    const ts = Date.now();
    const useCase = await createUseCase(request, PROJECT_NAME, `Tap out ${ts}`, '', 'Rider');
    const extra = await createScenario(request, PROJECT_NAME, `Gate is stuck ${ts}`, 'Alternative');
    await setScenarioSteps(request, extra, [`Clerk ${ts} opens it by hand`]);
    await addScenarioToUseCase(request, PROJECT_NAME, useCase.id, extra.id);

    const page = await adminContext.newPage();
    const reader = new UseCaseEditorPage(page);
    const scenario = new ScenarioEditorPage(page);
    await page.goto(`/projects/${enc}/use-cases/${useCase.id}`);
    await reader.selectScenario(extra.name);
    await reader.editScenario();
    await scenario.editStepName(0, `Clerk ${ts} opens the gate`);
    await scenario.saveAndReturn();
    // Opened without a step, it still shows which one was changed.
    await expect(page.getByTestId('use-case-scenario-saved')).toBeVisible();
    await expect(page.locator('.step-saved')).toContainText(`Clerk ${ts} opens the gate`);
    await page.reload();
    await reader.expectScenario(extra.name);
    await expect(page.getByTestId('use-case-scenario-saved')).toHaveCount(0);

    await reader.removeAdditionalScenario(extra.name);
    await reader.expectScenario(useCase.name);
    await expect(page.getByTestId('use-case-scenario-name')).toBeFocused();
    await page.close();
  });
});
