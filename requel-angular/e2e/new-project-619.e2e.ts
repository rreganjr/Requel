import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import { createImportFixture, deleteProject, listProjectNames } from './fixtures/api-helper';
import { NewProjectPage } from './pages/NewProjectPage';

// #619: the New project wizard writes nothing before its last button, creates the project once, and keeps
// it when a step after the create fails. The e2e server runs with AI off, so the tests that start from an
// idea or a document answer the availability check and the start themselves; the review they open is the
// dev fixture's, and the project, its tags and its review are real. domains-516 covers a domain.

const PREFIX = `e2e-new-${Date.now()}`;

test.afterAll(async ({ request }) => {
  for (const name of await listProjectNames(request)) {
    if (name.startsWith(PREFIX)) {
      await deleteProject(request, name);
    }
  }
});

/** Every command the page sends, by type. */
function commandsOf(page: Page): string[] {
  const sent: string[] = [];
  page.on('request', r => {
    const command = /\/api\/commands\/(\w+)/.exec(r.url())?.[1];
    if (command) sent.push(command);
  });
  return sent;
}

/** The server says it can draft and extract. */
async function withAi(page: Page): Promise<void> {
  await page.route('**/api/imports/availability**', route => route.fulfill({
    json: { available: true, reason: null, maxUploadBytes: 10_485_760, maxTextChars: 200_000,
      mediaTypes: ['text/plain', 'text/markdown'] },
  }));
}

test.describe('New project wizard (#619)', () => {

  test('writes nothing until the last button, and Back keeps what was entered', async ({ adminContext, request }) => {
    const name = `${PREFIX}-empty`;
    const page = await adminContext.newPage();
    const sent = commandsOf(page);
    const wizard = new NewProjectPage(page);
    await wizard.goto();
    await wizard.continueTo('details');
    await wizard.fillName(name);
    await wizard.continueTo('tags');
    await wizard.addTag('pilot');
    await wizard.back('details');
    await expect(page.locator('#name')).toHaveValue(name);
    await wizard.continueTo('tags');
    await expect(page.getByTestId('tag-draft-chip')).toHaveCount(1);
    expect(sent).toEqual([]);
    expect(await listProjectNames(request)).not.toContain(name);

    await wizard.create();
    await expect(page).toHaveURL(new RegExp(`/projects/${name}$`));
    expect(sent.filter(c => c === 'EditProject')).toHaveLength(1);
    await page.getByTestId('workspace-edit').click();
    await expect(page.locator('[data-testid="tag-chip"][data-tag="pilot"]')).toBeVisible();
    await page.close();
  });

  test('leaving part way asks first and creates nothing', async ({ adminContext, request }) => {
    const name = `${PREFIX}-left`;
    const page = await adminContext.newPage();
    const wizard = new NewProjectPage(page);
    await wizard.goto();
    await wizard.continueTo('details');
    await wizard.fillName(name);
    await wizard.back('start');
    page.once('dialog', dialog => dialog.dismiss());
    await wizard.wizard.cancelButton().click();
    await wizard.wizard.expectActiveStep('start');
    page.once('dialog', dialog => dialog.accept());
    await wizard.wizard.cancelButton().click();
    await expect(page).toHaveURL(/\/projects$/);
    expect(await listProjectNames(request)).not.toContain(name);
    await page.close();
  });

  test('with AI off, only an idea or a document is unavailable, and says why', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await new NewProjectPage(page).goto();
    await expect(page.getByTestId('project-start-source')).toBeDisabled();
    await expect(page.getByTestId('project-wizard')).toContainText('AI is off');
    await expect(page.getByTestId('project-start-empty')).toBeEnabled();
    await page.close();
  });

  test('an idea fills in the details, and a draft that is refused is retried without a second project',
    async ({ adminContext, request, apiErrors }) => {
      apiErrors.expect(400, '/api/commands/StartDocumentImport');
      const name = `${PREFIX}-idea`;
      const page = await adminContext.newPage();
      const sent = commandsOf(page);
      await withAi(page);
      let starts = 0;
      await page.route('**/api/commands/StartDocumentImport', async route => {
        if (++starts === 1) {
          await route.fulfill({ status: 400, json: { success: false, entityType: 'StartDocumentImport', entity: null,
            error: "This project doesn't allow sending its text to an external AI provider.", violations: null } });
          return;
        }
        await route.fulfill({ json: { success: true, entityType: 'StartDocumentImport', violations: null, error: null,
          entity: { id: await createImportFixture(request, name, 'PROPOSE') } } });
      });

      const wizard = new NewProjectPage(page);
      await wizard.goto();
      await wizard.startFrom('source');
      await wizard.continueTo('source');
      await page.getByTestId('project-idea').fill(`${name}\n\nNeighbors borrow tools and bring them back on time.`);
      await wizard.continueTo('details');
      await expect(page.locator('#name')).toHaveValue(name);
      await expect(page.locator('#description')).toHaveValue('Neighbors borrow tools and bring them back on time.');
      await wizard.continueTo('tags');
      await wizard.wizard.expectContinueLabel('Create project & draft');
      await wizard.create();

      // The project is there and usable; only the draft is left, with the idea still in hand.
      await expect(page.getByTestId('project-recovery')).toContainText(`${name} was created`);
      await expect(page.getByTestId('project-setup-import')).toContainText('external AI provider');
      await expect(page.getByTestId('project-idea')).toHaveValue(/Neighbors borrow tools/);
      expect(await listProjectNames(request)).toContain(name);

      await page.getByTestId('project-retry-import').click();
      await expect(page).toHaveURL(new RegExp(`/projects/${name}/imports/\\d+$`));
      await expect(page.getByTestId('import-candidate').first()).toBeVisible();
      expect(sent.filter(c => c === 'EditProject')).toHaveLength(1);
      await page.close();
    });

  test('a document is staged on Source and sent after the project is created', async ({ adminContext, request }) => {
    const name = `${PREFIX}-document`;
    const page = await adminContext.newPage();
    const sent = commandsOf(page);
    await withAi(page);
    await page.route('**/api/commands/StartDocumentImport', async route => route.fulfill({
      json: { success: true, entityType: 'StartDocumentImport', violations: null, error: null,
        entity: { id: await createImportFixture(request, name) } } }));

    const wizard = new NewProjectPage(page);
    await wizard.goto();
    await wizard.startFrom('source');
    await wizard.continueTo('source');
    await page.getByTestId('project-source-document').click();
    await page.getByTestId('project-file').setInputFiles({ name: `${name}.md`, mimeType: 'text/markdown',
      buffer: Buffer.from('# Tool library\n\nMembers borrow tools.') });
    await expect(page.getByTestId('staged-file-name')).toHaveText(`${name}.md`);
    expect(sent).toEqual([]);
    await wizard.continueTo('details');
    await expect(page.locator('#name')).toHaveValue(name);
    await wizard.continueTo('tags');
    await wizard.create();
    await expect(page).toHaveURL(new RegExp(`/projects/${name}/imports/\\d+$`));
    expect(sent.slice(0, 2)).toEqual(['EditProject', 'StartDocumentImport']);
    await page.close();
  });
});
