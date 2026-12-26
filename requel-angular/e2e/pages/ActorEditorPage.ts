import { Page, expect } from '@playwright/test';
import { BaseListPage, listUrl } from './BaseListPage';
import { completeCreateWizard } from './wizard';

export class ActorListPage extends BaseListPage {
  constructor(page: Page) {
    super(page);
  }

  async goto(projectName: string): Promise<void> {
    await this.gotoList(`/projects/${encodeURIComponent(projectName)}/actors`, '/actors');
  }

  async searchFor(name: string): Promise<void> {
    await this.searchWithPlaceholder('Filter actors', name);
  }

  async clickNewActor(): Promise<void> {
    await this.clickNewButton('New actor', '**/actors/new');
  }

  async clickActor(name: string): Promise<void> {
    await this.searchFor(name);
    await this.clickTableRow(name, /\/actors\/[A-Z]{2}-\w{6}/);
  }

  async expectActorInTable(name: string): Promise<void> {
    await this.searchFor(name);
    await this.expectTableRowVisible(name);
  }

  async expectActorNotInTable(name: string): Promise<void> {
    await this.searchFor(name);
    await this.expectTableRowNotVisible(name);
  }

  async countActorRows(nameSubstring: string): Promise<number> {
    await this.searchFor(nameSubstring);
    return this.countTableRows(nameSubstring);
  }
}

/**
 * An actor's page. Since #630 a saved actor has tabs: it opens on its form for someone who can edit it, or on
 * its description for anyone else (`reader`), and its goals, use cases and stories are on `openTab('traceability')`.
 */
export class ActorEditorPage {
  constructor(private page: Page) {}

  async openTab(tab: 'actor' | 'traceability' | 'notes'): Promise<void> {
    await this.page.getByTestId(`actor-editor-tab-${tab}`).click();
    await expect(this.page.getByTestId(`actor-editor-panel-${tab}`)).toBeVisible();
  }

  reader() {
    return this.page.getByTestId('actor-reader');
  }

  saveButton() {
    return this.page.getByTestId('actor-save').getByRole('button');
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

  /** #611 */
  async selectKind(label: 'Person' | 'System'): Promise<void> {
    await this.page.getByTestId('actor-kind').click();
    await this.page.getByRole('option', { name: label, exact: true }).click();
  }

  async expectKind(label: 'Person' | 'System'): Promise<void> {
    await expect(this.page.getByTestId('actor-kind')).toContainText(label);
  }

  async save(): Promise<void> {
    // Create is a wizard since #173; a saved actor has Save actor.
    if (await completeCreateWizard(this.page, /\/api\/commands\/EditActor/)) {
      return;
    }
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/EditActor')),
      this.saveButton().click(),
    ]);
    if (!response.ok()) {
      throw new Error(`EditActor failed: ${response.status()} ${await response.text()}`);
    }
  }

  async copy(): Promise<void> {
    await this.page.getByTestId('actor-copy').click();
    // Register the response waiter before clicking Yes — the API call fires immediately on confirm.
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/CopyActor')),
      this.page.getByRole('button', { name: 'Yes' }).click(),
    ]);
    if (!response.ok()) {
      throw new Error(`CopyActor failed: ${response.status()} ${await response.text()}`);
    }
  }

  async delete(): Promise<void> {
    await this.page.getByTestId('actor-delete').click();
    await this.page.getByRole('button', { name: 'Yes' }).click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  async navigateBack(projectName: string): Promise<void> {
    await this.page.getByTestId('actor-back').click();
    await this.page.waitForURL(listUrl(projectName, 'actors'));
  }

  async expectNameValue(name: string): Promise<void> {
    await expect(this.page.locator('#name')).toHaveValue(name);
  }

  async currentUrl(): Promise<string> {
    return this.page.url();
  }

  // ── Goals ──

  private goalRow(goalName: string) {
    return this.page.getByTestId('actor-goal-row').filter({ hasText: goalName });
  }

  async addGoal(goalName: string): Promise<void> {
    await this.page.getByTestId('actor-add-goal').click();
    const dialog = this.page.getByRole('dialog', { name: 'Select Goal' });
    await dialog.waitFor({ state: 'visible' });
    await dialog.getByTestId('entity-selector-search').fill(goalName);
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/AddGoalToGoalContainer')),
      dialog.getByTestId('entity-selector-row').filter({ hasText: goalName }).first().click(),
    ]);
    if (!response.ok()) {
      throw new Error(`AddGoalToGoalContainer failed: ${response.status()} ${await response.text()}`);
    }
  }

  async removeGoal(goalName: string): Promise<void> {
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/RemoveGoalFromGoalContainer')),
      this.goalRow(goalName).getByTestId('actor-remove-goal').click(),
    ]);
    if (!response.ok()) {
      throw new Error(`RemoveGoalFromGoalContainer failed: ${response.status()} ${await response.text()}`);
    }
  }

  async clickGoal(goalName: string): Promise<void> {
    await this.goalRow(goalName).getByTestId('actor-goal-link').first().click();
  }

  async expectGoalInTable(goalName: string): Promise<void> {
    await expect(this.goalRow(goalName).first()).toBeVisible();
  }

  async expectGoalNotInTable(goalName: string): Promise<void> {
    await expect(this.goalRow(goalName)).toHaveCount(0);
  }

  // ── Use cases and stories ──

  private useRow(type: 'use-case' | 'story', name: string) {
    return this.page.getByTestId(`actor-${type}-row`).filter({ hasText: name });
  }

  /** The item is listed once, with the role this actor has in it. */
  async expectUse(type: 'use-case' | 'story', name: string, role: 'Primary actor' | 'Additional actor'): Promise<void> {
    await expect(this.useRow(type, name)).toHaveCount(1);
    await expect(this.useRow(type, name).locator('app-tag')).toHaveText(role);
  }

  async expectNoUse(type: 'use-case' | 'story', name: string): Promise<void> {
    await expect(this.useRow(type, name)).toHaveCount(0);
  }

  async openUse(type: 'use-case' | 'story', name: string): Promise<void> {
    await this.useRow(type, name).getByTestId(`actor-${type}-link`).click();
  }

  /** Makes it an additional actor of the use case or story. */
  async addTo(type: 'use-case' | 'story', name: string): Promise<void> {
    await this.page.getByTestId(`actor-add-to-${type}`).click();
    const dialog = this.page.getByRole('dialog', { name: type === 'story' ? 'Add to Story' : 'Add to Use Case' });
    await dialog.getByTestId('entity-selector-search').fill(name);
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/AddActorToActorContainer')),
      dialog.getByTestId('entity-selector-row').filter({ hasText: name }).first().click(),
    ]);
    if (!response.ok()) {
      throw new Error(`AddActorToActorContainer failed: ${response.status()} ${await response.text()}`);
    }
  }

  removeButton(type: 'use-case' | 'story', name: string) {
    return this.useRow(type, name).getByTestId(`actor-remove-from-${type}`).getByRole('button');
  }

  async removeFrom(type: 'use-case' | 'story', name: string): Promise<void> {
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/RemoveActorFromActorContainer')),
      this.removeButton(type, name).click(),
    ]);
    if (!response.ok()) {
      throw new Error(`RemoveActorFromActorContainer failed: ${response.status()} ${await response.text()}`);
    }
  }
}
