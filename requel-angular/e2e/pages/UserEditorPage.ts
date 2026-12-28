import { Page, expect } from '@playwright/test';

export class UserListPage {
  constructor(private page: Page) {}

  async goto(): Promise<void> {
    await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/users') && r.status() === 200),
      this.page.goto('/users'),
    ]);
  }

  async searchFor(text: string): Promise<void> {
    await this.page.getByTestId('data-table-search').fill(text);
  }

  async clickNewUser(): Promise<void> {
    await this.page.getByTestId('user-list-new').click();
    await this.page.waitForURL('**/users/new');
  }

  /** The user's row, by the username under the name (#641): a search finds names and emails too. */
  private row(username: string) {
    return this.page.getByTestId('user-list-row').filter({ has: this.page.getByText(username, { exact: true }) });
  }

  async clickUser(username: string): Promise<void> {
    await this.searchFor(username);
    await this.row(username).first().click();
    await this.page.waitForURL(url => url.pathname === `/users/${encodeURIComponent(username)}`);
    // The URL changes before the form has its values; anything typed before that would be overwritten.
    await expect(this.page.locator('#name')).not.toHaveValue('');
  }

  async expectUserInTable(username: string): Promise<void> {
    await this.searchFor(username);
    await expect(this.row(username).first()).toBeVisible();
  }
}

export class UserEditorPage {
  constructor(private page: Page) {}

  /** #641: the form is on three tabs. */
  async openTab(tab: 'details' | 'roles' | 'password'): Promise<void> {
    await this.page.getByTestId(`user-tab-${tab}`).click();
    await expect(this.page.getByTestId(`user-tab-${tab}`)).toHaveAttribute('aria-current', 'page');
  }

  private organizationSelect() {
    return this.page.getByTestId('user-organization');
  }

  async fillUsername(username: string): Promise<void> {
    await this.page.locator('#username').fill(username);
  }

  async fillName(name: string): Promise<void> {
    const input = this.page.locator('#name');
    await input.clear();
    await input.fill(name);
  }

  async fillEmail(email: string): Promise<void> {
    await this.page.locator('#email').fill(email);
  }

  async fillOrganization(org: string): Promise<void> {
    // p-select with [editable]="true": fill() opens an overlay appended to <body>.
    // Selecting an actual option closes it through Optimus UI's own path; if the
    // requested test org is not in this database, any existing org is sufficient.
    const input = this.organizationSelect().locator('input');
    await input.fill(org);
    const option = this.page.getByRole('option', { name: org, exact: true });
    if (await option.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true, () => false)) {
      await option.click();
    } else {
      await this.page.getByRole('option').first().click();
    }
  }

  async fillPassword(password: string): Promise<void> {
    // p-password wraps the real <input>. fill() sets the value directly but does not
    // fire per-character input events that Optimus UI's onInput/onModelChange requires.
    // pressSequentially types one character at a time, firing keydown+input+keyup per
    // char so the ControlValueAccessor propagates the value to the Angular signal.
    // focus() is used instead of click() so that an open p-select dropdown (from org field)
    // does not intercept the action — focus() calls element.focus() directly, bypassing
    // Playwright's overlay intercept check.
    // #password / #repassword are now the real inputs: app-field puts the caller's
    // controlId on the inner input rather than the p-password host (issue #132).
    await this.openTab('password');
    const pwInput = this.page.locator('#password');
    await pwInput.focus();
    await pwInput.pressSequentially(password);
    const rpwInput = this.page.locator('#repassword');
    await rpwInput.focus();
    await rpwInput.pressSequentially(password);
  }

  /** Click the role's checkbox by its label, such as "Project user". */
  async selectRole(label: string): Promise<void> {
    await this.openTab('roles');
    await this.page.getByTestId('user-role-label').filter({ hasText: label }).click();
  }

  async save(): Promise<void> {
    // Wait for the EditUser command to complete before returning. Without this,
    // waitForLoadState('domcontentloaded') resolves immediately (no page navigation
    // for existing-user edits), and a subsequent page.reload() races the API call.
    const [response] = await Promise.all([
      this.page.waitForResponse(r => r.url().includes('/api/commands/EditUser')),
      this.page.getByTestId('user-save').click(),
    ]);
    if (!response.ok()) {
      throw new Error(`EditUser command failed: ${response.status()} ${await response.text()}`);
    }
  }

  async expectNameValue(name: string, timeout = 10000): Promise<void> {
    await expect(this.page.locator('#name')).toHaveValue(name, { timeout });
  }

  async expectUsernameValue(username: string): Promise<void> {
    await expect(this.page.locator('#username')).toHaveValue(username);
  }

  async expectUsernameDisabled(): Promise<void> {
    await expect(this.page.locator('#username')).toBeDisabled();
  }
}
