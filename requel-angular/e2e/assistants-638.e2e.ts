import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import { addUserStakeholder, createProject, deleteProject } from './fixtures/api-helper';

// #638: the Assistants page. Checks are switched for the project and re-run once by choice; AI
// definitions and data handling have tabs of their own. AI being off doesn't matter: definitions are
// seeded either way. CI runs without a dictionary, which the word checks need, so what a chosen check
// finds, and what it leaves alone, is in ProjectAssistantSettingsIT.

const ts = Date.now();
const PROJECT_NAME = `e2e-assistants-${ts}`;
const enc = encodeURIComponent(PROJECT_NAME);
const PAGE = `/projects/${enc}/assistants`;
const SPELLING = 'legacy-lexical';
const VAGUE = 'legacy-lexical-vague-word';

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Assistants page #638 e2e project');
  // Someone who can see the project but change nothing in it.
  await addUserStakeholder(request, PROJECT_NAME, 'project', []);
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

const toggle = (page: Page, id: string) => page.getByTestId(`assistant-toggle-${id}`).getByRole('switch');
const row = (page: Page, id: string) => page.getByTestId(`rerun-${id}`).getByRole('checkbox');

/** Switches a check and waits until it is saved. */
async function setCheck(page: Page, id: string, on: boolean): Promise<void> {
  await toggle(page, id).click();
  await expect(page.getByTestId(`assistant-toggle-${id}-state`)).toHaveText('Saved');
  await expect(toggle(page, id)).toBeChecked({ checked: on });
}

/** Unticks every check the dialog starts with. */
async function chooseNone(page: Page): Promise<void> {
  await expect(row(page, VAGUE)).toBeChecked();
  const chosen = page.getByTestId('rerun-dialog').getByRole('checkbox', { checked: true });
  for (let left = await chosen.count(); left > 0; left--) {
    await chosen.first().press('Space');
    await expect(chosen).toHaveCount(left - 1);
  }
}

test.describe('Assistants page (#638)', () => {
  // The first test sets the checks the second one starts from.
  test.describe.configure({ mode: 'serial' });

  test('opens from Project tools; a check is switched for the project and stays so', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`/projects/${enc}`);
    await page.getByTestId('workspace-tool-assistants').click();
    await page.waitForURL(`**${PAGE}`);
    await expect(page.getByTestId('automatic-checks')).toContainText('Flags words the spell checker does not recognize.');
    await expect(toggle(page, 'legacy-step-structure')).toBeChecked();

    await setCheck(page, SPELLING, false);
    await expect(toggle(page, SPELLING)).toBeFocused();
    await page.reload();
    await expect(toggle(page, SPELLING)).not.toBeChecked();
    await expect(toggle(page, VAGUE)).toBeChecked();
    await page.getByTestId('assistants-back').click();
    await page.waitForURL(`**/projects/${enc}`);
    await page.close();
  });

  test('a check that is off runs once when it is chosen, by keyboard, and stays off', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(PAGE);

    const open = page.getByTestId('assistants-rerun').locator('button');
    await open.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Re-run checks' });
    await expect(dialog).toBeVisible();
    await expect(row(page, SPELLING)).not.toBeChecked();
    await expect(row(page, VAGUE)).toBeChecked();
    await expect(page.getByTestId(`rerun-default-${SPELLING}`)).toHaveText('Off');

    // None chosen can't be run; Escape gives the focus back.
    await chooseNone(page);
    await expect(page.getByTestId('rerun-submit').locator('button')).toBeDisabled();
    await page.getByTestId('rerun-reset').click();
    await expect(row(page, VAGUE)).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();

    // Spelling alone.
    await page.keyboard.press('Enter');
    await chooseNone(page);
    await row(page, SPELLING).press('Space');
    await expect(page.getByTestId('rerun-submit')).toContainText('Run 1 check');
    const sent = page.waitForRequest(r => r.url().endsWith('/api/commands/AnalyzeProject'));
    await page.getByTestId('rerun-submit').locator('button').press('Enter');
    expect((await sent).postDataJSON()).toEqual({ projectName: PROJECT_NAME, assistantIds: [SPELLING] });
    await expect(page.getByTestId('assistants-status')).toContainText('1 check is running');
    await expect(open).toBeFocused();

    await page.reload();
    await expect(toggle(page, SPELLING)).not.toBeChecked();
    await page.close();
  });

  test('a refused re-run and a refused setting say why and can be tried again', async ({ adminContext, apiErrors }) => {
    apiErrors.expect(500, '/api/commands/EditProjectAssistantSetting');
    apiErrors.expect(500, '/api/commands/AnalyzeProject');
    const page = await adminContext.newPage();
    await page.goto(PAGE);
    await page.route('**/api/commands/*', route => route.fulfill({ status: 500, contentType: 'application/json',
      body: JSON.stringify({ success: false, error: 'The server is busy.' }) }));
    await toggle(page, VAGUE).click();
    await expect(page.getByTestId(`assistant-toggle-${VAGUE}-error`)).toHaveText('The server is busy.');
    await expect(toggle(page, VAGUE)).toBeChecked();
    await page.getByTestId('assistants-rerun').locator('button').click();
    await row(page, SPELLING).check();
    await page.getByTestId('rerun-submit').locator('button').click();
    await expect(page.getByTestId('rerun-error')).toContainText('The server is busy.');
    await expect(row(page, SPELLING)).toBeChecked();
    await page.unroute('**/api/commands/*');
    await page.getByTestId('rerun-submit').locator('button').click();
    await expect(page.getByTestId('assistants-status')).toContainText('checks are running');
    await page.close();
  });

  test('data handling keeps the external provider apart from what is masked', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(PAGE);
    await page.getByTestId('assistants-tab-data-handling').click();
    await page.waitForURL(`**${PAGE}?tab=data-handling`);
    const setting = (key: string) => page.getByTestId(`data-handling-toggle-${key}`).getByRole('switch');
    await expect(setting('egress.external')).toBeChecked();
    await setting('egress.external').click();
    await expect(page.getByTestId('data-handling-rule')).toContainText('Remote AI requests are blocked');
    await expect(page.getByTestId('data-handling-toggle-egress.external-state')).toHaveText('Saved');
    await setting('redaction.phone').click();
    await expect(page.getByTestId('data-handling-toggle-redaction.phone-state')).toHaveText('Saved');
    await page.reload();
    await expect(setting('egress.external')).not.toBeChecked();
    await expect(setting('redaction.phone')).not.toBeChecked();
    await expect(setting('redaction.email')).toBeChecked();
    await page.goBack();
    await expect(page.getByTestId('automatic-checks')).toBeVisible();
    await page.close();
  });

  test('the definitions keep their filter while one is customized, compared and reverted', async ({ adminContext }) => {
    const KEY = 'ai-review-story';
    const page = await adminContext.newPage();
    await page.goto(`${PAGE}?tab=definitions`);
    await page.getByTestId('data-table-search').fill('story');
    await expect(page).toHaveURL(/q=story/);
    await expect(page.getByTestId('definition-row')).toHaveCount(1);
    await page.getByTestId(`definition-fork-${KEY}`).locator('button').click();
    await page.waitForURL(`**/definitions/${KEY}`);
    await page.getByTestId('definition-instructions').fill('Our story rules.');
    // Unsaved: the comparison says so, and coming back finds it.
    await page.getByTestId('definition-compare').click();
    await expect(page.getByTestId('definition-compare-unsaved')).toBeVisible();
    await expect(page.getByTestId('definition-edit')).toBeFocused();
    await page.getByTestId('definition-edit').click();
    await expect(page.getByTestId('definition-instructions')).toHaveValue('Our story rules.');
    await page.getByTestId('definition-save').locator('button').click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await page.getByTestId('definition-back').click();
    await expect(page).toHaveURL(/tab=definitions&q=story|q=story&tab=definitions/);
    await expect(page.getByTestId(`definition-source-${KEY}`)).toHaveText(/Project override\s*v2/);

    await page.getByTestId(`definition-compare-${KEY}`).click();
    await expect(page.getByTestId('compare-current')).toContainText('Our story rules.');
    await expect(page.getByTestId('compare-target')).toContainText('Bundled');
    const revert = page.getByTestId('definition-revert').locator('button');
    await revert.click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
    await expect(revert).toBeFocused();
    await revert.click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Revert' }).click();
    await expect(page.getByTestId(`definition-source-${KEY}`)).toContainText('Bundled');
    await expect(page.getByTestId('data-table-search')).toHaveValue('story');
    await page.close();
  });

  test('someone who can only read sees the checks and data handling, and changes nothing', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await page.goto(PAGE);
    await expect(toggle(page, VAGUE)).toBeDisabled();
    await expect(page.getByTestId('assistants-rerun')).toHaveCount(0);
    await expect(page.getByTestId('assistants-tab-definitions')).toHaveCount(0);
    await page.getByTestId('assistants-tab-data-handling').click();
    await expect(page.getByTestId('data-handling-toggle-egress.external').getByRole('switch')).toBeDisabled();
    await page.goto(`${PAGE}?tab=definitions`);
    await expect(page.getByTestId('definitions-forbidden')).toBeVisible();
    await page.close();
  });

  test('fits a narrow window, dialog included', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    const fits = async () => expect(await page.evaluate(() => {
      const main = document.querySelector('main') ?? document.body;
      return main.scrollWidth - main.clientWidth;
    })).toBeLessThanOrEqual(0);
    await page.goto(PAGE);
    await expect(toggle(page, VAGUE)).toBeVisible();
    await fits();
    await page.getByTestId('assistants-rerun').locator('button').click();
    await expect(page.getByTestId('rerun-submit')).toBeInViewport();
    await page.keyboard.press('Escape');
    for (const tab of ['definitions', 'data-handling']) {
      await page.getByTestId(`assistants-tab-${tab}`).click();
      await expect(page.getByTestId(tab === 'definitions' ? 'definition-row' : 'data-handling').first()).toBeVisible();
      await fits();
    }
    await page.goto(`/projects/${enc}/definitions/ai-review-goal`);
    await expect(page.getByTestId('definition-form')).toBeVisible();
    await fits();
    await page.close();
  });
});
