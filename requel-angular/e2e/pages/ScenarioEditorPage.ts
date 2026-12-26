import { Locator, Page, expect } from '@playwright/test';
import { BaseListPage, listUrl } from './BaseListPage';
import { completeCreateWizard } from './wizard';

export class ScenarioListPage extends BaseListPage {
  constructor(page: Page) {
    super(page);
  }

  async goto(projectName: string): Promise<void> {
    await this.gotoList(`/projects/${encodeURIComponent(projectName)}/scenarios`, '/scenarios');
  }

  async clickNewScenario(): Promise<void> {
    await this.clickNewButton('New scenario', '**/scenarios/new');
  }

  async clickScenario(name: string): Promise<void> {
    // #628: a saved scenario opens on its steps; the name is on the Details tab.
    await this.openTableRow(name, /\/scenarios\/[A-Z]{2}-\w{6}/);
    await expect(this.page.getByTestId('scenario-sequence')).toBeVisible();
  }

  async expectScenarioInTable(name: string): Promise<void> {
    await this.expectTableRowVisible(name);
  }

  async expectScenarioNotInTable(name: string): Promise<void> {
    await this.expectTableRowNotVisible(name);
  }
}

/**
 * Page object for the scenario editor.
 *
 * `/scenarios/new` is a wizard (Details, then Steps). Since #628 a saved scenario's page has tabs and
 * opens on its steps: the name, type and description are on Details. A step is added and edited in a
 * dialog, and what is done to a row is in its menu; nothing is saved until Save scenario.
 */
export class ScenarioEditorPage {
  constructor(private page: Page) {}

  private saveButton() {
    return this.page.getByTestId('scenario-save');
  }

  stepRows(): Locator {
    return this.page.getByTestId('scenario-step-row');
  }

  /** Once it is known who uses each step, a row says so, and its name and menu have what can be done. */
  async usageKnown(): Promise<void> {
    await expect(this.page.getByTestId('scenario-sequence')).toBeVisible();
    await expect(this.page.locator('[data-testid="scenario-sequence"][aria-busy]')).toHaveCount(0);
  }

  /** A row, by the name it shows. */
  step(name: string): Locator {
    return this.stepRows().filter({ has: this.page.getByTestId('scenario-step-name').filter({ hasText: name }) });
  }

  async openTab(tab: 'steps' | 'details' | 'used' | 'notes'): Promise<void> {
    await this.page.getByTestId(`scenario-editor-tab-${tab}`).click();
    await expect(this.page.getByTestId(`scenario-editor-panel-${tab}`)).toBeVisible();
  }

  /** The fields are on the wizard's first step for a new scenario, and on the Details tab for a saved one. */
  private async showFields(): Promise<void> {
    const details = this.page.getByTestId('scenario-editor-tab-details');
    await expect(details.or(this.page.getByTestId('scenario-wizard'))).toBeVisible();
    if (await details.count()) await this.openTab('details');
    await expect(this.page.locator('#name')).toBeVisible();
  }

  async fillName(name: string): Promise<void> {
    await this.showFields();
    await this.page.locator('#name').fill(name);
  }

  async fillText(text: string): Promise<void> {
    await this.showFields();
    await this.page.locator('#text').fill(text);
  }

  /**
   * Select a scenario type via Optimus UI p-select.
   */
  async selectType(type: 'Primary' | 'PreCondition' | 'Optional' | 'Alternative' | 'Exception'): Promise<void> {
    await this.showFields();
    await this.page.getByTestId('scenario-type').click();
    await this.page.getByRole('option', { name: type }).click();
  }

  async save(): Promise<void> {
    // Create is a wizard since #173; edit still has a Save button.
    if ((await this.page.getByTestId('wizard-continue').count()) > 0) {
      await completeCreateWizard(this.page, /\/api\/commands\/EditScenario/);
      return;
    }

    await expect(this.saveButton()).toBeEnabled();
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/EditScenario')),
      this.saveButton().click(),
    ]);
    if (!response.ok()) {
      throw new Error(`EditScenario failed: ${response.status()} ${await response.text()}`);
    }
    const result = await response.json() as { success?: boolean; error?: string };
    if (result.success === false) {
      throw new Error(`EditScenario failed: ${result.error ?? 'command returned success=false'}`);
    }
    // The page takes the saved scenario from the answer, and has nothing left to save then.
    await expect(this.saveButton().locator('button')).toBeDisabled();
  }

  async copy(): Promise<void> {
    await this.page.getByTestId('scenario-copy').click();
    // Register the response waiter before clicking Yes — the API call fires immediately on confirm.
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/CopyScenario')),
      this.page.getByRole('button', { name: 'Yes' }).click(),
    ]);
    if (!response.ok()) {
      throw new Error(`CopyScenario failed: ${response.status()} ${await response.text()}`);
    }
  }

  async delete(): Promise<void> {
    await this.page.getByTestId('scenario-delete').click();
    await this.page.getByRole('button', { name: 'Yes' }).click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  async navigateBack(projectName: string): Promise<void> {
    await this.page.getByTestId('scenario-back').click();
    await this.page.waitForURL(listUrl(projectName, 'scenarios'));
  }

  /** #625: opened from a use case, it saves and goes back there. */
  async saveAndReturn(): Promise<void> {
    await this.page.getByTestId('scenario-save-return').click();
    await this.page.waitForURL(/\/use-cases\/[A-Z]{2}-\w{6}/);
  }

  async expectNameValue(name: string): Promise<void> {
    await this.showFields();
    await expect(this.page.locator('#name')).toHaveValue(name);
  }

  async expectTypeValue(type: string): Promise<void> {
    await this.showFields();
    await expect(this.page.getByTestId('scenario-type')).toContainText(type);
  }

  // ── Steps ─────────────────────────────────────────────────────────────────

  addStepDialog(): Locator {
    return this.page.getByRole('dialog', { name: 'Add step' });
  }

  editStepDialog(): Locator {
    return this.page.getByRole('dialog', { name: 'Edit step' });
  }

  /** Opens Add step for the end of the list. */
  async openAddStep(): Promise<void> {
    await this.page.getByTestId('scenario-add-step').click();
    await expect(this.addStepDialog()).toBeVisible();
  }

  /** In Add step: Reuse existing or Write new. */
  async chooseAddMode(mode: 'Reuse existing' | 'Write new'): Promise<void> {
    await this.addStepDialog().getByTestId('add-step-mode').getByText(mode, { exact: true }).click();
  }

  /** Writes a new step in the open Add step dialog. */
  async writeInDialog(name: string): Promise<void> {
    await this.chooseAddMode('Write new');
    await this.addStepDialog().getByTestId('step-form-name').fill(name);
    await this.addStepDialog().getByTestId('add-step-add').click();
    await expect(this.addStepDialog()).toHaveCount(0);
  }

  /** Links one of the project's steps in the open Add step dialog. */
  async reuseInDialog(name: string): Promise<void> {
    await this.addStepDialog().getByTestId('add-step-search').fill(name);
    await this.addStepDialog().getByTestId('add-step-option').filter({ hasText: name }).getByTestId('add-step-reuse').click();
    await expect(this.addStepDialog()).toHaveCount(0);
  }

  /** Adds a new step to the end of the list. */
  async addStep(name: string): Promise<void> {
    await this.openAddStep();
    await this.writeInDialog(name);
  }

  async expectStepCount(n: number): Promise<void> {
    await expect(this.stepRows()).toHaveCount(n);
  }

  async expectStepName(index: number, name: string): Promise<void> {
    await expect(this.stepRows().nth(index).getByTestId('scenario-step-name')).toHaveText(name);
  }

  /** The names of all rows, in order; a sub-scenario's too. */
  async expectSteps(names: string[]): Promise<void> {
    await expect(this.page.locator('[data-testid="scenario-step-name"], [data-testid="scenario-step-link"]')).toHaveText(names);
  }

  /** Asserts that the row at `index` is a sub-scenario: a link to its page. */
  async expectSubScenarioStepLink(index: number, name: string): Promise<void> {
    await expect(
      this.stepRows().nth(index).getByTestId('scenario-step-link')
    ).toHaveText(name);
  }

  /** Runs an action from a row's menu. */
  async stepAction(row: Locator, action: string): Promise<void> {
    await this.usageKnown();
    await row.getByTestId('scenario-step-menu').click();
    await this.page.getByRole('menuitem', { name: action, exact: true }).click();
  }

  /**
   * Takes a step out of the list. A saved one asks first, and the button says whether that deletes it.
   */
  async removeStep(index: number, confirm: 'Remove' | 'Remove and delete' | null = 'Remove and delete'): Promise<void> {
    const initialCount = await this.stepRows().count();
    await this.stepAction(this.stepRows().nth(index), 'Remove from scenario');
    if (confirm) await this.page.getByRole('alertdialog').getByRole('button', { name: confirm, exact: true }).click();
    await expect(this.stepRows()).toHaveCount(initialCount - 1);
  }

  /** Opens the dialog for a step that only this scenario uses. */
  async openStepEdit(index: number): Promise<void> {
    await this.usageKnown();
    await this.stepRows().nth(index).getByTestId('scenario-step-name').click();
    await expect(this.editStepDialog()).toBeVisible();
  }

  async applyStepEdit(): Promise<void> {
    await this.editStepDialog().getByTestId('scenario-step-edit-apply').click();
    await expect(this.editStepDialog()).toHaveCount(0);
  }

  /** Renames a step that only this scenario uses, in its dialog. */
  async editStepName(index: number, name: string): Promise<void> {
    await this.openStepEdit(index);
    await this.editStepDialog().getByTestId('step-form-name').fill(name);
    await this.applyStepEdit();
  }

  // ── Sub-scenario selector dialog ─────────────────────────────────────────

  /** Locator for the dialog content. Optimus UI renders the dialog into <body>
   * via appendTo="body", so this can't be scoped to the editor's DOM. */
  private selectorDialog() {
    return this.page.locator('.scenario-selector-dialog');
  }

  /** Click the "Add Sub-scenario" button on the steps section. */
  async clickAddSubScenario(): Promise<void> {
    await this.page.getByTestId('scenario-add-sub').click();
  }

  /** Wait for the selector dialog to be open and visible. */
  async expectSelectorDialogOpen(): Promise<void> {
    await expect(this.selectorDialog()).toBeVisible();
  }

  /** Wait for the selector dialog to close. */
  async expectSelectorDialogClosed(): Promise<void> {
    await expect(this.selectorDialog()).not.toBeVisible();
  }

  /**
   * Pick an existing scenario from the selector's table by name. Filters the
   * table via the search input first to keep the click target unique even
   * when the project has many scenarios.
   */
  async pickScenarioInDialog(name: string): Promise<void> {
    await this.page.getByTestId('scenario-selector-search').fill(name);
    await this.selectorDialog()
      .getByTestId('scenario-selector-row')
      .filter({ hasText: name })
      .first()
      .click();
  }

  /** Toggle the inline "New Scenario" create form inside the selector dialog. */
  async openNewScenarioFormInDialog(): Promise<void> {
    await this.page.getByTestId('scenario-selector-new-button').click();
    await expect(this.page.getByTestId('scenario-selector-create-form')).toBeVisible();
  }

  /** Fill the inline new-scenario name input. */
  async fillNewScenarioName(name: string): Promise<void> {
    const input = this.page.getByTestId('scenario-selector-name-input');
    // The dialog moves the focus to its search once it is open, and on a slow machine that can be in
    // the middle of this: the name then ends up in the search.
    await expect(async () => {
      await input.fill(name);
      await expect(input).toHaveValue(name, { timeout: 500 });
    }).toPass({ timeout: 15000 });
  }

  /**
   * Click the inline form's "Create & Add" button and wait for the
   * EditScenario command response so the test can synchronously act on the
   * new step that the dialog appends to the parent scenario.
   */
  async clickCreateAndAddInDialog(): Promise<void> {
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/EditScenario')),
      this.page.getByTestId('scenario-selector-create-add').click(),
    ]);
    if (!response.ok()) {
      throw new Error(`EditScenario failed inside selector dialog: ${response.status()} ${await response.text()}`);
    }
  }

  /**
   * Dismiss the selector dialog by pressing Escape — exercises Optimus UI's
   * built-in Esc-to-close path which fires (onHide) → the dialog's onHide()
   * handler. We don't expose an explicit close button on the dialog header,
   * so Esc is the cleanest way to drive cancel.
   */
  async cancelSelectorDialog(): Promise<void> {
    await this.page.keyboard.press('Escape');
    await this.expectSelectorDialogClosed();
  }

  /** Moves a step with the arrow keys on its drag handle. */
  async moveStepWithKeys(fromIndex: number, toIndex: number): Promise<void> {
    await this.stepRows().nth(fromIndex).getByTestId('scenario-step-drag-handle').focus();
    const key = toIndex > fromIndex ? 'ArrowDown' : 'ArrowUp';
    for (let i = fromIndex; i !== toIndex; i += Math.sign(toIndex - fromIndex)) {
      await this.page.keyboard.press(key);
      // The focus goes with the row, so the next key moves the same step.
      await expect(this.stepRows().nth(i + Math.sign(toIndex - fromIndex)).getByTestId('scenario-step-drag-handle')).toBeFocused();
    }
  }
}
