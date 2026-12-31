import { Page, expect } from '@playwright/test';
import { BaseListPage, listUrl } from './BaseListPage';

export class TermListPage extends BaseListPage {
  constructor(page: Page) {
    super(page);
  }

  async goto(projectName: string): Promise<void> {
    await this.gotoList(`/projects/${encodeURIComponent(projectName)}/terms`, '/terms');
  }

  async searchFor(name: string): Promise<void> {
    await this.searchWithPlaceholder('Filter terms', name);
  }

  async clickNewTerm(): Promise<void> {
    await this.clickNewButton('New term', '**/terms/new');
  }

  async clickTerm(name: string): Promise<void> {
    await this.searchFor(name);
    await this.clickTableRow(name, /\/terms\/[A-Z]{2}-\w{6}/);
  }

  async expectTermInTable(name: string): Promise<void> {
    await this.searchFor(name);
    await this.expectTableRowVisible(name);
  }

  async expectTermNotInTable(name: string): Promise<void> {
    await this.searchFor(name);
    await this.expectTableRowNotVisible(name);
  }
}

/**
 * A glossary term's page. Since #633 a saved term has tabs: it opens on its form for someone who can edit it, or
 * on its definition for anyone else (`reader`), and the items that use it are on `openTab('usage')`.
 */
export class TermEditorPage {
  constructor(private page: Page) {}

  async openTab(tab: 'definition' | 'usage' | 'notes'): Promise<void> {
    await this.page.getByTestId(`term-editor-tab-${tab}`).click();
    await expect(this.page.getByTestId(`term-editor-panel-${tab}`)).toBeVisible();
  }

  reader() {
    return this.page.getByTestId('term-reader');
  }

  saveButton() {
    return this.page.getByTestId('term-save').getByRole('button');
  }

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

  // Use saveNew() when creating a term — Angular navigates with replaceUrl:true after
  // the API responds, and Playwright can cancel waitForResponse when it sees replaceState.
  // waitForURL is the right signal for creation; waitForResponse is right for edits.
  async saveNew(): Promise<void> {
    // Angular navigates with replaceUrl:true (history.replaceState) — no load event fires.
    // waitUntil:'commit' gates only on the URL changing, not on a subsequent load.
    await this.page.getByTestId('term-save').click();
    await this.page.waitForURL(/\/terms\/[A-Z]{2}-\w{6}/, { waitUntil: 'commit', timeout: 10000 });
  }

  async save(): Promise<void> {
    await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/EditGlossaryTerm')),
      this.page.getByTestId('term-save').click(),
    ]);
  }

  async delete(): Promise<void> {
    await this.page.getByTestId('term-delete').click();
    await this.page.getByRole('button', { name: 'Yes' }).click();
    await this.page.waitForURL(/\/terms(\?.*)?$/);
  }

  async navigateBack(projectName: string): Promise<void> {
    await this.page.getByTestId('term-back').click();
    await this.page.waitForURL(listUrl(projectName, 'terms'));
  }

  async expectNameValue(name: string): Promise<void> {
    await expect(this.page.locator('#name')).toHaveValue(name);
  }

  async expectTextValue(text: string): Promise<void> {
    await expect(this.page.locator('#text')).toHaveValue(text);
  }

  /**
   * Wait for the PAGE-LEVEL <p-message> to render with the given text. Since #132 this
   * carries only failures with no field to attach to — a command-level rejection or a
   * violation whose property does not map to a control. A field's own complaint renders
   * inline instead; use expectFieldError for those.
   */
  async expectErrorMessage(message: string | RegExp): Promise<void> {
    await expect(this.page.getByTestId('term-error')).toBeVisible();
    await expect(this.page.getByTestId('term-error')).toContainText(message);
  }

  /**
   * Wait for an inline field error under one of the app-field rows (#132). app-field
   * stamps every one with data-testid="field-error", so this matches the first — the
   * editor's rows are asserted in order and Term is the first row.
   */
  async expectFieldError(message: string | RegExp): Promise<void> {
    const error = this.page.getByTestId('field-error').first();
    await expect(error).toBeVisible();
    await expect(error).toContainText(message);
  }

  /**
   * Pick a canonical term in the p-select. Opens the dropdown, clicks the
   * matching option, then waits for the select's panel to close so callers
   * can act on the dirtied form synchronously.
   */
  async selectCanonicalTerm(name: string): Promise<void> {
    await this.page.getByTestId('term-canonical-select').click();
    await this.page.getByRole('option', { name, exact: true }).click();
  }

  async expectAlternateTerm(name: string): Promise<void> {
    await expect(this.page.getByTestId('term-alternate-row').filter({ hasText: name })).toBeVisible();
  }

  async clickAlternateTerm(name: string): Promise<void> {
    await this.page.getByTestId('term-alternate-row').filter({ hasText: name }).click();
  }

  // ── Used in ──

  /** The items under one heading, such as `Uses “Transit card”` or `Other references`. */
  usageGroup(title: string) {
    return this.page.getByTestId('term-usage-group')
      .filter({ has: this.page.getByRole('heading', { level: 2, name: title, exact: true }) });
  }

  async expectUsage(title: string, items: string[]): Promise<void> {
    await expect(this.usageGroup(title).getByTestId('term-usage-link')).toHaveText(items);
  }

  /** Replace wording in one item. */
  async replaceIn(title: string, item: string): Promise<void> {
    await this.usageGroup(title).getByTestId('term-usage-row').filter({ hasText: item }).getByTestId('term-replace').click();
  }

  /** Opens the review of a bulk replacement, which writes nothing. */
  async reviewReplacements(title: string) {
    await this.usageGroup(title).getByTestId('term-review-replacements').click();
    const review = this.page.getByRole('dialog', { name: 'Review replacements' });
    await expect(review).toBeVisible();
    return review;
  }
}
