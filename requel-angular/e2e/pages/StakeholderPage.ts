import { Locator, Page, expect } from '@playwright/test';
import { FormWizardPage } from './FormWizardPage';

/** #631: the Stakeholders list, and the choice of what to add. */
export class StakeholderListPage {
  constructor(private page: Page) {}

  async goto(projectName: string, query = ''): Promise<void> {
    await this.page.goto(`/projects/${encodeURIComponent(projectName)}/stakeholders${query}`);
    // Nobody of the type asked for: the list says so instead of counting them.
    await expect(this.page.getByTestId('stakeholder-list-count').or(this.page.getByTestId('stakeholder-list-no-match'))).toBeVisible();
  }

  row(name: string): Locator {
    return this.page.locator('tr.dt-row').filter({ has: this.page.getByRole('link', { name, exact: true }) });
  }

  async showType(label: 'All' | 'Project users' | 'No linked account'): Promise<void> {
    await this.page.getByTestId('stakeholder-type-filter').getByText(label, { exact: true }).click();
  }

  async add(kind: 'user' | 'no-account'): Promise<void> {
    await this.page.getByTestId('stakeholder-add').locator('button').click();
    await this.page.getByTestId(`stakeholder-add-${kind}`).click();
    await expect(this.page.getByTestId('stakeholder-wizard')).toBeVisible();
  }
}

/** #631: a stakeholder's page, with its Details, Project access and Goals tabs, and the create wizard. */
export class StakeholderPage {
  readonly wizard: FormWizardPage;

  constructor(private page: Page) {
    this.wizard = new FormWizardPage(page);
  }

  async openTab(tab: 'details' | 'access' | 'goals'): Promise<void> {
    await this.page.getByTestId(`stakeholder-editor-tab-${tab}`).click();
    await expect(this.page.getByTestId(`stakeholder-editor-panel-${tab}`)).toBeVisible();
  }

  team(): Locator { return this.page.getByTestId('stakeholder-team'); }
  name(): Locator { return this.page.getByTestId('stakeholder-name'); }
  text(): Locator { return this.page.getByTestId('stakeholder-text'); }
  reader(): Locator { return this.page.getByTestId('stakeholder-reader'); }
  banner(): Locator { return this.page.getByTestId('stakeholder-update-banner'); }
  error(): Locator { return this.page.getByTestId('stakeholder-error'); }
  /** The box itself, by its permission key. */
  box(key: string): Locator { return this.page.locator(`[id="perm-${key}"]`); }
  included(key: string): Locator { return this.page.getByTestId(`stakeholder-included-${key}`); }
  saveDetailsButton(): Locator { return this.page.getByTestId('stakeholder-save').locator('button'); }
  saveAccessButton(): Locator { return this.page.getByTestId('stakeholder-save-access').locator('button'); }

  async showItemTypes(label: 'Requirements' | 'Solution model' | 'Project' | 'All item types'): Promise<void> {
    await this.page.getByTestId('stakeholder-permission-filter').click();
    await this.page.getByRole('option', { name: label, exact: true }).click();
  }

  async saveDetails(): Promise<void> {
    await this.save(this.saveDetailsButton());
  }

  async saveAccess(): Promise<void> {
    await this.save(this.saveAccessButton());
  }

  private async save(button: Locator): Promise<void> {
    await Promise.all([
      this.page.waitForResponse(r => /\/api\/commands\/Edit(NonUser|User)Stakeholder/.test(r.url()) && r.ok()),
      button.click(),
    ]);
    await expect(button).toBeDisabled();
  }

  async addGoal(name: string): Promise<void> {
    await this.page.getByTestId('stakeholder-add-goal').locator('button').click();
    await this.page.getByTestId('entity-selector-search').fill(name);
    await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/AddGoalToGoalContainer') && r.ok()),
      this.page.getByTestId('entity-selector-row').filter({ hasText: name }).click(),
    ]);
    await expect(this.goalRow(name)).toBeVisible();
  }

  async removeGoal(name: string): Promise<void> {
    await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/RemoveGoalFromGoalContainer') && r.ok()),
      this.goalRow(name).getByTestId('stakeholder-remove-goal').locator('button').click(),
    ]);
    await expect(this.goalRow(name)).toHaveCount(0);
  }

  goalRow(name: string): Locator {
    return this.page.getByTestId('stakeholder-goal-row').filter({ hasText: name });
  }
}
