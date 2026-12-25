import { Page, Response, expect } from '@playwright/test';
import { FormWizardPage } from './FormWizardPage';

/**
 * The New project wizard (#619): Starting point, Source for an idea or a document, Project details and
 * Tags. Only the last button writes, unlike the other create wizards, which save on their first step.
 */
export class NewProjectPage {
  readonly wizard: FormWizardPage;

  constructor(private page: Page) {
    this.wizard = new FormWizardPage(page);
  }

  async goto(): Promise<void> {
    await this.page.goto('/projects/new');
    await this.wizard.expectActiveStep('start');
  }

  async startFrom(choice: 'empty' | 'source' | 'domain'): Promise<void> {
    await this.page.getByTestId(`project-start-${choice}`).check();
  }

  /** #644: preview a domain, and use the version shown. */
  async chooseDomain(key: string): Promise<void> {
    await this.page.getByTestId(`project-domain-open-${key}`).getByRole('button').click();
    await expect(this.page.getByTestId('domain-key')).toHaveText(key);
    await expect(this.page.getByTestId('project-wizard')).toBeHidden();
    await this.page.getByTestId('project-domain-use').getByRole('button').click();
    await expect(this.page.getByTestId(`project-domain-${key}`)).toContainText('Selected');
  }

  /** Continue, and expect the step it leads to. */
  async continueTo(step: 'source' | 'details' | 'tags'): Promise<void> {
    await this.wizard.continueButton().click();
    await this.wizard.expectActiveStep(step);
  }

  async back(to: 'start' | 'source' | 'details'): Promise<void> {
    await this.wizard.backButton().click();
    await this.wizard.expectActiveStep(to);
  }

  async fillName(name: string): Promise<void> {
    await this.page.locator('#name').fill(name);
  }

  async addTag(tag: string): Promise<void> {
    await this.page.getByTestId('tag-draft-input').fill(tag);
    await this.page.getByTestId('tag-draft-add').locator('button').click();
    await expect(this.page.locator(`[data-testid="tag-draft-chip"][data-tag="${tag}"]`)).toBeVisible();
  }

  /** The last button. Resolves with the create's response, which must have worked. */
  async create(): Promise<Response> {
    const [created] = await Promise.all([
      this.page.waitForResponse(r => /\/api\/commands\/EditProject/.test(r.url())),
      this.wizard.continueButton().click(),
    ]);
    expect(created.ok(), await created.text()).toBe(true);
    return created;
  }
}
