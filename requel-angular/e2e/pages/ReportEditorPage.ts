import { Page, expect } from '@playwright/test';
import { BaseListPage, listUrl } from './BaseListPage';

export class ReportListPage extends BaseListPage {
  constructor(page: Page) {
    super(page);
  }

  async goto(projectName: string): Promise<void> {
    await this.gotoList(`/projects/${encodeURIComponent(projectName)}/reports`, '/reports');
  }

  async searchFor(name: string): Promise<void> {
    await this.searchWithPlaceholder('Filter reports', name);
  }

  async clickNewReport(): Promise<void> {
    await this.page.getByTestId('report-list-new').click();
    await this.page.waitForURL('**/reports/new');
  }

  async clickEdit(name: string): Promise<void> {
    await this.searchFor(name);
    const row = this.page.getByTestId('report-list-row').filter({ hasText: name }).first();
    await row.getByTestId('report-list-menu').click();
    await this.page.getByRole('menuitem', { name: 'Edit template' }).click();
    await this.page.waitForURL(/\/reports\/[A-Z]{2}-\w{6}/);
    await expect(this.page.locator('#name')).not.toHaveValue('');
  }

  /** #636: Run & download, or for a report with parameters Configure run, which opens {@link ReportRunDrawer}. */
  async runFromList(name: string): Promise<void> {
    await this.searchFor(name);
    const row = this.page.getByTestId('report-list-row').filter({ hasText: name }).first();
    await row.getByTestId('report-list-run').click();
  }

  async expectReportInTable(name: string): Promise<void> {
    await this.searchFor(name);
    await this.expectTableRowVisible(name);
  }

  async expectReportNotInTable(name: string): Promise<void> {
    await this.searchFor(name);
    await this.expectTableRowNotVisible(name);
  }

  async expectNewButtonVisible(): Promise<void> {
    await expect(this.page.getByTestId('report-list-new')).toBeVisible();
  }

  async expectNewButtonHidden(): Promise<void> {
    await expect(this.page.getByTestId('report-list-new')).toHaveCount(0);
  }

  /** Why a report's run failed, in its row. */
  async expectError(name: string, message: string): Promise<void> {
    await expect(this.page.getByTestId('report-list-row').filter({ hasText: name }).getByTestId('report-list-run-error')).toContainText(message);
  }

  async expectLoadError(message: string): Promise<void> {
    await expect(this.page.getByTestId('report-list-error')).toContainText(message);
  }

  async expectEmptyState(): Promise<void> {
    await expect(this.page.getByTestId('report-list-empty')).toContainText('No reports yet');
  }
}

/** #636: where a report with parameters runs, from the list and from the editor. */
export class ReportRunDrawer {
  constructor(private page: Page) {}

  get panel() { return this.page.getByTestId('report-run-drawer'); }

  /** Open, with the focus in its first field. */
  async expectOpen(parameter: string): Promise<void> {
    await expect(this.page.getByTestId(`report-run-param-${parameter}`)).toBeFocused();
  }

  async fill(parameter: string, value: string): Promise<void> {
    await this.page.getByTestId(`report-run-param-${parameter}`).fill(value);
  }

  async submit(): Promise<void> {
    await this.page.getByTestId('report-run-submit').click();
  }
}

export class ReportEditorPage {
  constructor(private page: Page) {}

  async fillName(name: string): Promise<void> {
    const input = this.page.locator('#name');
    await input.clear();
    await input.fill(name);
  }

  async fillText(text: string): Promise<void> {
    const ta = this.page.locator('#text');
    await ta.clear();
    await ta.fill(text);
  }

  // report-editor uses replaceUrl:true on create (same as term-editor) — no load event
  // fires after history.replaceState(), so waitUntil:'commit' is required.
  async saveNew(): Promise<void> {
    await this.page.getByTestId('report-save').click();
    await this.page.waitForURL(/\/reports\/[A-Z]{2}-\w{6}/, { waitUntil: 'commit', timeout: 10000 });
  }

  async save(): Promise<void> {
    await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/EditReportGenerator')),
      this.page.getByTestId('report-save').click(),
    ]);
  }

  async run(): Promise<void> {
    await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/reports/') && r.url().includes('/run')),
      this.page.getByTestId('report-run').click(),
    ]);
  }

  async delete(): Promise<void> {
    await this.page.getByTestId('report-delete').click();
    await this.page.getByRole('button', { name: 'Yes' }).click();
    await this.page.waitForURL(/\/reports(\?.*)?$/);
  }

  async navigateBack(projectName: string): Promise<void> {
    await this.page.getByTestId('report-back').click();
    await this.page.waitForURL(listUrl(projectName, 'reports'));
  }

  async expectNameValue(name: string): Promise<void> {
    await expect(this.page.locator('#name')).toHaveValue(name);
  }
}
