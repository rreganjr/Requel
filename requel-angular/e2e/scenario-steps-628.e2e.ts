import type { APIRequestContext, Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  addIssue, addScenarioToUseCase, addUserStakeholder, createActor, createProject, createScenario, createUseCase, deleteProject, itemKey,
  ScenarioFixture, setPrimaryScenarioOnUseCase, setScenarioSteps, useExistingSteps,
} from './fixtures/api-helper';
import { ScenarioEditorPage } from './pages/ScenarioEditorPage';
import { UseCaseEditorPage } from './pages/UseCaseEditorPage';

// #628: a scenario opens on its steps. A step is shared by link: reordering or reusing one writes nothing
// to it, a shared one is edited for all its scenarios on its own page, and a copy takes its place in one
// scenario only. The Steps list and the step's page say where each step is used.

const PROJECT_NAME = `e2e-scenario-steps-628-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);
const urlOf = (scenario: ScenarioFixture) => `/projects/${enc}/scenarios/${scenario.id}`;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Scenario steps #628 e2e project');
  // Someone who can see the project but not edit its scenarios.
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
  await createActor(request, PROJECT_NAME, 'Rider');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

/** Two scenarios: `pay` has [tap, check, open], `cash` has [check]. The balance check is shared. */
async function sharedStep(request: APIRequestContext, name: string) {
  const ts = `${name} ${Date.now()}`;
  const pay = await createScenario(request, PROJECT_NAME, `Pay by card ${ts}`);
  const names = [`Rider taps the card ${ts}`, `Reader checks the balance ${ts}`, `Gate opens ${ts}`];
  const ids = await setScenarioSteps(request, pay, names);
  const cash = await createScenario(request, PROJECT_NAME, `Pay cash ${ts}`, 'Alternative');
  await useExistingSteps(request, cash, [ids[1]]);
  return { ts, pay, cash, names, ids, checkKey: await itemKey(request, PROJECT_NAME, 'steps', ids[1]) };
}

/** Saves, and gives back what was sent. */
async function save(page: Page, editor: ScenarioEditorPage): Promise<{ steps: Record<string, unknown>[] }> {
  const [sent] = await Promise.all([page.waitForRequest(r => r.url().includes('/api/commands/EditScenario')), editor.save()]);
  return sent.postDataJSON();
}

test.describe('Scenario steps (#628)', () => {

  test('a saved scenario opens on Steps; adding, reusing at a place and moving steps never writes to the shared one', async ({ adminContext, request }) => {
    const { ts, pay, cash, names, ids } = await sharedStep(request, 'order');
    const page = await adminContext.newPage();
    const editor = new ScenarioEditorPage(page);
    await page.goto(urlOf(cash));
    await expect(page.getByTestId('scenario-editor-tab-steps')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#name')).toHaveCount(0);
    await editor.expectSteps([names[1]]);

    // Above the first row, and below it.
    await editor.stepAction(editor.stepRows().nth(0), 'Add step above');
    await expect(editor.addStepDialog().getByTestId('add-step-place')).toContainText(`Insert before step 1, ${names[1]}.`);
    await editor.reuseInDialog(names[0]);
    await editor.stepAction(editor.stepRows().nth(1), 'Add step below');
    await editor.writeInDialog(`Driver gives change ${ts}`);
    await editor.moveStepWithKeys(2, 1);
    await editor.expectSteps([names[0], `Driver gives change ${ts}`, names[1]]);
    await expect(page.getByTestId('scenario-steps-unsaved')).toBeVisible();

    const sent = await save(page, editor);
    expect(sent.steps[0]).toEqual({ stepId: ids[0], isScenario: false });
    expect(sent.steps[1]).toMatchObject({ stepId: null, name: `Driver gives change ${ts}` });
    expect(sent.steps[2]).toEqual({ stepId: ids[1], isScenario: false });
    await expect(page.getByTestId('scenario-steps-unsaved')).toHaveCount(0);
    await page.reload();
    await editor.expectSteps([names[0], `Driver gives change ${ts}`, names[1]]);
    await expect(editor.step(names[0]).getByTestId('scenario-step-shared')).toHaveText(/Shared · 2 scenarios/);

    // Taken out of one scenario, a shared step stays in the other.
    await editor.stepAction(editor.stepRows().nth(0), 'Remove from scenario');
    await expect(page.getByRole('alertdialog')).toContainText('stays in');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove', exact: true }).click();
    await editor.save();
    await page.goto(urlOf(pay));
    await editor.expectSteps(names);
    await page.close();
  });

  test('a page that is behind keeps a newer wording, and a refused save has the other changes with it when it is saved again', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/EditScenario');
    const { pay, names, ids, ts } = await sharedStep(request, 'behind');
    const page = await adminContext.newPage();
    const editor = new ScenarioEditorPage(page);
    // Without live updates the page stays behind.
    await page.route('**/api/events/**', route => route.abort());
    await page.goto(urlOf(pay));
    await editor.expectSteps(names);

    const other = await adminContext.newPage();
    await other.goto(`/projects/${enc}/steps/${ids[1]}`);
    await other.getByTestId('step-name').fill(`Reader reads the balance ${ts}`);
    await Promise.all([
      other.waitForResponse(r => r.url().includes('/api/commands/EditScenarioStep') && r.ok()),
      other.getByTestId('step-save').click(),
    ]);

    await editor.moveStepWithKeys(0, 1);
    await editor.expectSteps([names[1], names[0], names[2]]);
    await editor.save();
    await editor.expectSteps([`Reader reads the balance ${ts}`, names[0], names[2]]);

    // Someone else took a step out and put one in: nothing is saved over that, and nothing here is lost.
    const fare = await createScenario(request, PROJECT_NAME, `Pay later ${ts}`);
    const [later] = await setScenarioSteps(request, fare, [`Rider signs ${ts}`]);
    await useExistingSteps(request, pay, [ids[1], later, ids[0]]);
    await editor.addStep(`Rider walks in ${ts}`);
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditScenario') && r.status() === 409),
      page.getByTestId('scenario-save').click(),
    ]);
    await expect(page.getByTestId('scenario-error')).toContainText('changed elsewhere, so nothing was saved');
    const both = [`Reader reads the balance ${ts}`, `Rider signs ${ts}`, names[0], `Rider walks in ${ts}`];
    await editor.expectSteps(both);
    await expect(page.getByTestId('scenario-update-banner')).toBeVisible();
    await editor.save();
    await page.reload();
    await editor.expectSteps(both);
    await other.close();
    await page.close();
  });

  test('Use a copy here replaces one occurrence for this scenario, once it is saved', async ({ adminContext, request }) => {
    const { pay, cash, names, ids, ts } = await sharedStep(request, 'copy');
    const page = await adminContext.newPage();
    const editor = new ScenarioEditorPage(page);
    await page.goto(urlOf(pay));
    const shared = editor.step(names[1]);
    await shared.getByTestId('scenario-step-shared').click();
    await expect(page.getByTestId('scenario-step-used-in')).toHaveText(`${pay.name} and ${cash.name}`);

    await page.getByTestId('scenario-step-copy').click();
    const dialog = page.getByRole('dialog', { name: 'Use a copy in this scenario' });
    await expect(dialog.getByTestId('copy-step-what')).toContainText(`${cash.name} keeps using the shared step`);
    await expect(dialog.getByTestId('copy-step-name')).toBeFocused();
    await dialog.getByTestId('copy-step-cancel').click();
    await expect(page.getByTestId('scenario-steps-unsaved')).toHaveCount(0);

    await page.getByTestId('scenario-step-copy').click();
    await dialog.getByTestId('copy-step-apply').click();
    await expect(dialog.getByTestId('copy-step-error')).toHaveText('The shared step has this name. Give the copy a different one.');
    await dialog.getByTestId('copy-step-name').fill(`Reader checks the pass ${ts}`);
    await page.keyboard.press('Enter');
    await expect(editor.stepRows().nth(1).getByTestId('scenario-step-note')).toHaveText('Copy');
    await editor.stepAction(editor.stepRows().nth(1), 'Cancel the copy');
    await editor.expectSteps(names);

    await editor.stepAction(editor.step(names[1]), 'Use a copy here');
    await dialog.getByTestId('copy-step-name').fill(`Reader checks the pass ${ts}`);
    await dialog.getByTestId('copy-step-apply').click();
    const sent = await save(page, editor);
    expect(sent.steps[1]).toMatchObject({ stepId: null, copyOfStepId: ids[1], name: `Reader checks the pass ${ts}` });
    await page.reload();
    await editor.expectSteps([names[0], `Reader checks the pass ${ts}`, names[2]]);
    await editor.usageKnown();
    await expect(page.getByTestId('scenario-step-shared')).toHaveCount(0);
    await page.goto(urlOf(cash));
    await editor.expectSteps([names[1]]);
    await page.close();
  });

  test('a copy whose shared step lost its other scenario is refused, and can be put back', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/EditScenario');
    const { pay, cash, names, ids, ts } = await sharedStep(request, 'last');
    const page = await adminContext.newPage();
    const editor = new ScenarioEditorPage(page);
    await page.goto(urlOf(pay));
    await editor.stepAction(editor.step(names[1]), 'Use a copy here');
    const dialog = page.getByRole('dialog', { name: 'Use a copy in this scenario' });
    await dialog.getByTestId('copy-step-name').fill(`Reader checks the pass ${ts}`);
    await dialog.getByTestId('copy-step-apply').click();
    await useExistingSteps(request, cash, [ids[0]]);

    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditScenario')),
      page.getByTestId('scenario-save').click(),
    ]);
    expect(response.status()).toBe(409);
    expect(await response.text()).toContain('SHARED_STEP_CHANGED');
    await expect(page.getByTestId('scenario-error')).toBeVisible();
    await expect(page.getByTestId('scenario-copy-problem')).toContainText('would delete it');
    await editor.expectSteps([names[0], `Reader checks the pass ${ts}`, names[2]]);

    await page.getByTestId('scenario-copy-cancel').click();
    await editor.expectSteps(names);
    await expect(page.getByTestId('scenario-copy-problem')).toHaveCount(0);
    // Only this scenario has it now, so it can be edited here.
    await editor.editStepName(1, `Reader checks the pass ${ts}`);
    await editor.save();
    await page.reload();
    await editor.expectSteps([names[0], `Reader checks the pass ${ts}`, names[2]]);
    await page.close();
  });

  test('Edit shared step says which scenarios it changes, changes them all, and goes back to the row', async ({ adminContext, request }) => {
    const { pay, cash, names, checkKey, ts } = await sharedStep(request, 'shared');
    const page = await adminContext.newPage();
    const editor = new ScenarioEditorPage(page);
    await page.goto(urlOf(pay));
    await editor.step(names[1]).getByTestId('scenario-step-shared').click();
    await page.getByTestId('scenario-step-edit-shared').click();
    await page.waitForURL(new RegExp(`/steps/${checkKey}\\?scenario=SC-`));
    await expect(page.getByTestId('step-shared-tag')).toBeVisible();
    await expect(page.getByTestId('step-shared-hint')).toHaveText('Saving changes this step in both scenarios.');
    await expect(page.getByTestId('step-used-in-row')).toHaveCount(2);
    await expect(page.getByTestId('step-used-in')).toContainText(cash.name);
    await expect(page.getByTestId('step-save')).toHaveText('Save shared step');

    await page.getByTestId('step-name').fill(`Reader reads the balance ${ts}`);
    await page.getByTestId('step-type').click();
    await page.getByRole('option', { name: 'Optional' }).click();
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditScenarioStep') && r.ok()),
      page.getByTestId('step-save').click(),
    ]);
    await page.getByTestId('step-back-to-scenario').click();
    await editor.expectSteps([names[0], `Reader reads the balance ${ts}`, names[2]]);
    await expect(editor.stepRows().nth(1).getByTestId('scenario-step-shared')).toBeFocused();
    await expect(page.getByTestId('scenario-step-used-in')).toContainText(cash.name);
    await page.goto(urlOf(cash));
    await editor.expectSteps([`Reader reads the balance ${ts}`]);
    await page.close();
  });

  test('the last use of a step is deleted with it, and a sub-scenario is not', async ({ adminContext, request }) => {
    const { ts, pay, names } = await sharedStep(request, 'last use');
    const sub = await createScenario(request, PROJECT_NAME, `Add money ${ts}`, 'Alternative');
    const page = await adminContext.newPage();
    const editor = new ScenarioEditorPage(page);
    await page.goto(urlOf(pay));
    await editor.clickAddSubScenario();
    await editor.pickScenarioInDialog(sub.name);
    await editor.save();
    await editor.expectSubScenarioStepLink(3, sub.name);

    await editor.stepAction(editor.step(names[2]), 'Remove from scenario');
    await expect(page.getByRole('alertdialog')).toContainText('the step is deleted, with its issues and annotations');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove and delete' }).click();
    await editor.stepAction(editor.stepRows().nth(2), 'Remove from scenario');
    await expect(page.getByRole('alertdialog')).toContainText('stays in the project as a scenario');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove', exact: true }).click();
    await editor.save();
    await editor.expectSteps([names[0], names[1]]);

    // The project's steps are there, and that one isn't.
    await page.goto(`/projects/${enc}/steps?q=${encodeURIComponent(ts)}`);
    await expect(page.getByTestId('step-row')).toHaveCount(2);
    await expect(page.getByTestId('step-row').filter({ hasText: names[2] })).toHaveCount(0);
    await page.goto(urlOf(sub));
    await editor.expectNameValue(sub.name);
    await page.close();
  });

  test('the Steps list has a shared step once, with where it is used and its issues, and keeps its filters', async ({ adminContext, request }) => {
    const { names, ids, cash, checkKey, ts } = await sharedStep(request, 'list');
    await addIssue(request, PROJECT_NAME, 'Step', ids[1], `Which balance ${ts}?`, false, 'HIGH');
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}/steps?q=${encodeURIComponent(ts)}`);
    const rows = page.getByTestId('step-row');
    await expect(rows).toHaveCount(3);
    await page.getByTestId('step-filter-shared').click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(names[1]);
    await expect(rows.first()).toContainText('Primary');
    await expect(rows.first().getByTestId('step-open-issues')).toContainText('High');

    // The count goes to where the step is used, and from there to the scenario, on that step.
    await rows.first().getByTestId('step-shared').click();
    await page.waitForURL(new RegExp(`/steps/${checkKey}#used-in$`));
    await expect(page.locator('#stepUsedInTitle')).toBeFocused();
    await page.getByTestId('step-back').click();
    await page.waitForURL(/shared=1/);
    await expect(rows).toHaveCount(1);
    await expect(page.getByTestId('data-table-search')).toHaveValue(ts);

    await rows.first().getByTestId('step-open').click();
    await page.getByRole('link', { name: `Open scenario ${cash.name}` }).click();
    const row = page.getByTestId('scenario-step-row').first();
    await expect(row.getByTestId('scenario-step-shared')).toBeFocused();
    await row.getByTestId('scenario-step-issues').click();
    await expect(page.getByTestId('annotation-issue').filter({ hasText: `Which balance ${ts}?` })).toBeVisible();
    await page.close();
  });

  test('from a use case: a look at the step keeps the way back, and Save & return shows the copy', async ({ adminContext, request }) => {
    const { pay, cash, names, ts } = await sharedStep(request, 'return');
    const useCase = await createUseCase(request, PROJECT_NAME, `Ride ${ts}`, '', 'Rider');
    await setPrimaryScenarioOnUseCase(request, PROJECT_NAME, useCase.id, cash.id);
    await addScenarioToUseCase(request, PROJECT_NAME, useCase.id, pay.id);

    const page = await adminContext.newPage();
    const reader = new UseCaseEditorPage(page);
    const editor = new ScenarioEditorPage(page);
    await page.goto(`/projects/${enc}/use-cases/${useCase.id}`);
    await reader.selectScenario(pay.name);
    await reader.editStep(names[1]);
    // The step is shared, so the page opens on where it is used.
    await expect(page.getByTestId('scenario-step-used-in')).toContainText(cash.name);
    await page.getByTestId('scenario-step-edit-shared').click();
    await page.getByTestId('step-back-to-scenario').click();
    await expect(page.getByTestId('scenario-back-to-use-case')).toHaveText(`Back to ${useCase.name}`);

    await editor.stepAction(editor.step(names[1]), 'Use a copy here');
    const dialog = page.getByRole('dialog', { name: 'Use a copy in this scenario' });
    await dialog.getByTestId('copy-step-name').fill(`Reader checks the pass ${ts}`);
    await dialog.getByTestId('copy-step-apply').click();
    await editor.saveAndReturn();
    await reader.expectScenario(pay.name);
    await expect(page.locator('.step-saved')).toContainText(`Reader checks the pass ${ts}`);
    await page.close();
  });

  test('someone who cannot edit reads the steps and the step\'s page, without the actions', async ({ projectContext, request }) => {
    const { pay, cash, names } = await sharedStep(request, 'reader');
    const page = await projectContext.newPage();
    const editor = new ScenarioEditorPage(page);
    await page.goto(urlOf(pay));
    await editor.expectSteps(names);
    await page.getByTestId('scenario-step-shared').click();
    await expect(page.getByTestId('scenario-step-used-in')).toContainText(cash.name);
    for (const id of ['scenario-save', 'scenario-copy', 'scenario-delete', 'scenario-add-step', 'scenario-add-sub', 'scenario-step-menu',
      'scenario-step-drag-handle', 'scenario-step-copy', 'scenario-step-edit-shared']) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }
    await editor.openTab('details');
    await expect(page.getByTestId('scenario-reader')).toBeVisible();
    await expect(page.locator('#name')).toHaveCount(0);
    await editor.openTab('used');
    await expect(page.getByTestId('scenario-add-referrer')).toHaveCount(0);
    await editor.openTab('steps');
    await editor.step(names[1]).getByTestId('scenario-step-name').click();
    await expect(page.getByTestId('step-reader')).toBeVisible();
    await expect(page.getByTestId('step-save')).toHaveCount(0);
    await expect(page.getByTestId('step-used-in-row')).toHaveCount(2);
    await page.close();
  });

  test('with the keyboard, in a narrow window', async ({ adminContext, request }) => {
    const { pay, names, ts } = await sharedStep(request, 'narrow');
    const page = await adminContext.newPage();
    const editor = new ScenarioEditorPage(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(urlOf(pay));
    await editor.expectSteps(names);

    await editor.moveStepWithKeys(0, 2);
    await editor.expectSteps([names[1], names[2], names[0]]);
    await editor.stepRows().nth(1).getByTestId('scenario-step-name').focus();
    await page.keyboard.press('Enter');
    await expect(editor.editStepDialog()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(editor.editStepDialog()).toHaveCount(0);
    await expect(editor.stepRows().nth(1).getByTestId('scenario-step-name')).toBeFocused();

    await page.getByTestId('scenario-step-shared').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('scenario-step-use')).toBeVisible();

    await page.getByTestId('scenario-add-step').locator('button').focus();
    await page.keyboard.press('Enter');
    await expect(editor.addStepDialog().getByTestId('add-step-search')).toBeFocused();
    await page.keyboard.type(`Rider sits down ${ts}`);
    await editor.addStepDialog().getByTestId('add-step-write-instead').click();
    await expect(editor.addStepDialog().getByTestId('step-form-name')).toBeFocused();
    await page.keyboard.press('Enter');
    await editor.expectSteps([names[1], names[2], names[0], `Rider sits down ${ts}`]);

    // Nothing runs off the side.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for (const row of await editor.stepRows().all()) {
      const box = (await row.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      const menu = (await row.getByTestId('scenario-step-menu').boundingBox())!;
      expect(menu.x + menu.width).toBeLessThanOrEqual(390);
    }
    await editor.save();
    await page.close();
  });
});
