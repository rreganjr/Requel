import { Page, expect } from '@playwright/test';
import { BaseListPage, listUrl } from './BaseListPage';
import { completeCreateWizard } from './wizard';

export class UseCaseListPage extends BaseListPage {
  constructor(page: Page) {
    super(page);
  }

  async goto(projectName: string): Promise<void> {
    await this.gotoList(`/projects/${encodeURIComponent(projectName)}/use-cases`, '/use-cases');
  }

  async clickNewUseCase(): Promise<void> {
    await this.clickNewButton('New use case', '**/use-cases/new');
  }

  async clickUseCase(name: string): Promise<void> {
    // #625: it opens to be read, so there is no form to wait for.
    await this.openTableRow(name, /\/use-cases\/[A-Z]{2}-\w{6}/);
    await expect(this.page.getByTestId('use-case-reader')).toBeVisible();
  }

  async expectUseCaseInTable(name: string): Promise<void> {
    await this.expectTableRowVisible(name);
  }

  async expectUseCaseNotInTable(name: string): Promise<void> {
    await this.expectTableRowNotVisible(name);
  }

  async countUseCaseRows(name: string): Promise<number> {
    return this.countTableRows(name);
  }
}

export class UseCaseEditorPage {
  constructor(private page: Page) {}

  private primaryActorSelect() {
    return this.page.getByTestId('use-case-primary-actor');
  }

  private tableRows(testId: string, name: string) {
    return this.page.getByTestId(testId).filter({ hasText: name });
  }

  /** #625: a saved use case opens to be read; its form is behind Edit use case. */
  async edit(): Promise<void> {
    await this.page.getByTestId('use-case-edit').click();
    await expect(this.page.getByTestId('use-case-edit-form')).toBeVisible();
  }

  async openTab(tab: 'scenarios' | 'traceability' | 'actors' | 'notes'): Promise<void> {
    await this.page.getByTestId(`use-case-editor-tab-${tab}`).click();
    await expect(this.page.getByTestId(`use-case-editor-panel-${tab}`)).toBeVisible();
  }

  async fillName(name: string): Promise<void> {
    const input = this.page.locator('#name');
    await input.clear();
    await input.fill(name);
  }

  async fillDescription(text: string): Promise<void> {
    const ta = this.page.locator('#text');
    await ta.clear();
    await ta.fill(text);
  }

  async selectPrimaryActor(actorName: string): Promise<void> {
    await this.primaryActorSelect().click();
    await this.page.getByRole('option', { name: actorName }).click();
  }

  /**
   * Open the primary-actor p-select, assert the named actor is one of the
   * options, and close the dropdown again. Used to verify that newly-created
   * actors flow through to the dropdown's option list.
   */
  async expectActorInPrimaryActorDropdown(actorName: string): Promise<void> {
    await this.primaryActorSelect().click();
    await expect(this.page.getByRole('option', { name: actorName })).toBeVisible();
    await this.page.keyboard.press('Escape');
  }

  async save(): Promise<void> {
    // Create is a wizard since #173; edit still has a Save button.
    if (await completeCreateWizard(this.page, /\/api\/commands\/EditUseCase/)) {
      return;
    }
    await this.page.getByTestId('use-case-save').click();
    // Back on the page once it is saved.
    await expect(this.page.getByTestId('use-case-reader')).toBeVisible();
  }

  async copy(): Promise<void> {
    // Scoped to the header actions: the key under the title (#542) has its own copy button,
    // named "Copy key UC-…", which a bare name: 'Copy' also matches.
    await this.page.locator('.page-actions').getByRole('button', { name: 'Copy' }).click();
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/CopyUseCase')),
      this.page.getByRole('button', { name: 'Yes' }).click(),
    ]);
    if (!response.ok()) {
      throw new Error(`CopyUseCase failed: ${response.status()} ${await response.text()}`);
    }
  }

  async delete(): Promise<void> {
    // By testid, as the other editors do: a role match on 'Delete' also hits every 'Delete issue' /
    // 'Delete position' button in the annotations panel once an assistant has annotated the use case.
    await this.page.getByTestId('use-case-delete').click();
    await this.page.getByRole('button', { name: 'Yes' }).click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  async navigateBack(projectName: string): Promise<void> {
    await this.page.getByTestId('use-case-back').click();
    await this.page.waitForURL(listUrl(projectName, 'use-cases'));
  }

  async expectName(name: string): Promise<void> {
    await expect(this.page.getByRole('heading', { level: 1 })).toHaveText(name);
  }

  // ── Linked items: goals and stories on Traceability, additional actors on Actors ──

  private async addViaSelector(
    buttonTestId: string,
    dialogName: string,
    entityName: string,
    commandUrlFragment: string
  ): Promise<void> {
    await this.page.getByTestId(buttonTestId).click();
    const dialog = this.page.getByRole('dialog', { name: dialogName });
    await dialog.waitFor({ state: 'visible' });
    await dialog.getByTestId('entity-selector-search').fill(entityName);
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes(commandUrlFragment)),
      dialog.getByTestId('entity-selector-row').filter({ hasText: entityName }).first().click(),
    ]);
    if (!response.ok()) {
      throw new Error(`${commandUrlFragment} failed: ${response.status()} ${await response.text()}`);
    }
  }

  private async removeFromTable(rowTestId: string, removeButtonTestId: string, entityName: string, commandUrlFragment: string): Promise<void> {
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes(commandUrlFragment)),
      this.tableRows(rowTestId, entityName)
               .getByTestId(removeButtonTestId)
               .click(),
    ]);
    if (!response.ok()) {
      throw new Error(`${commandUrlFragment} failed: ${response.status()} ${await response.text()}`);
    }
  }

  async addGoal(goalName: string): Promise<void> {
    await this.addViaSelector('use-case-add-goal', 'Select Goal', goalName, '/api/commands/AddGoalToGoalContainer');
  }

  async removeGoal(goalName: string): Promise<void> {
    await this.removeFromTable('use-case-goal-row', 'use-case-remove-goal', goalName, '/api/commands/RemoveGoalFromGoalContainer');
  }

  async clickGoal(goalName: string): Promise<void> {
    await this.tableRows('use-case-goal-row', goalName)
      .getByTestId('use-case-goal-link')
      .first()
      .click();
  }

  async addStory(storyName: string): Promise<void> {
    await this.addViaSelector('use-case-add-story', 'Select Story', storyName, '/api/commands/AddStoryToStoryContainer');
  }

  async removeStory(storyName: string): Promise<void> {
    await this.removeFromTable('use-case-story-row', 'use-case-remove-story', storyName, '/api/commands/RemoveStoryFromStoryContainer');
  }

  async addAdditionalActor(actorName: string): Promise<void> {
    await this.addViaSelector('use-case-add-actor', 'Select Actor', actorName, '/api/commands/AddActorToActorContainer');
  }

  async removeAdditionalActor(actorName: string): Promise<void> {
    await this.removeFromTable('use-case-actor-row', 'use-case-remove-actor', actorName, '/api/commands/RemoveActorFromActorContainer');
  }

  async addAdditionalScenario(scenarioName: string): Promise<void> {
    await this.addViaSelector('use-case-add-scenario', 'Select Scenario', scenarioName, '/api/commands/AddScenarioToUseCase');
  }

  async removeAdditionalScenario(scenarioName: string): Promise<void> {
    await this.selectScenario(scenarioName);
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/RemoveScenarioFromUseCase')),
      this.page.getByTestId('use-case-remove-scenario').click(),
    ]);
    if (!response.ok()) {
      throw new Error(`RemoveScenarioFromUseCase failed: ${response.status()} ${await response.text()}`);
    }
  }

  async expectInTable(name: string): Promise<void> {
    await expect(
      this.page.locator('[data-testid$="-row"]', { hasText: name }).first()
    ).toBeVisible();
  }

  async expectNotInTable(name: string): Promise<void> {
    await expect(
      this.page.locator('[data-testid$="-row"]', { hasText: name })
    ).toHaveCount(0);
  }

  // ── The scenario reader ──

  scenarioItem(name: string) {
    return this.page.getByTestId('use-case-scenario-item').filter({ hasText: name });
  }

  async selectScenario(name: string): Promise<void> {
    await this.scenarioItem(name).click();
    await this.expectScenario(name);
  }

  /** The scenario shown beside the list. */
  async expectScenario(name: string): Promise<void> {
    await expect(this.page.getByTestId('use-case-scenario-name')).toHaveText(name);
  }

  async showAs(view: 'Steps' | 'Diagram'): Promise<void> {
    await this.page.getByTestId('use-case-scenario-view').getByText(view, { exact: true }).click();
  }

  async editScenario(): Promise<void> {
    await this.page.getByTestId('use-case-edit-scenario').click();
    await this.page.waitForURL(/\/scenarios\/[A-Z]{2}-\w{6}/);
  }

  async editStep(name: string): Promise<void> {
    await this.page.getByTestId('use-case-step').filter({ hasText: name }).getByTestId('use-case-edit-step').click();
    await this.page.waitForURL(/\/scenarios\/[A-Z]{2}-\w{6}/);
  }
}
