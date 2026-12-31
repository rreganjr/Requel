import { test, expect } from './fixtures/auth';
import {
  createGoal, createProject, deleteProject, addUserStakeholder, addProjectDictionaryWord,
  exportProjectXml, importProjectXml, removeInstallDictionaryWordByLemma,
} from './fixtures/api-helper';
import { SidebarPage } from './pages/SidebarPage';
import { gotoAndWaitForGet } from './helpers/navigation';

/**
 * Issue #319: a project's Dictionary page (left nav, add, remove, read-only without
 * Project[Edit]) and the admin Installation dictionary page. #634: its two tabs, and what stopping
 * an ignore clears.
 */
const nonce = Date.now();
const PROJECT_NAME = `e2e-dictionary-${nonce}`;
// Letters only: the words must be single tokens, and unlikely to be in any dictionary.
const suffix = nonce.toString(36).replace(/[0-9]/g, 'q');
const PROJECT_WORD = `requelproj${suffix}`;
const READONLY_WORD = `requelread${suffix}`;
const INSTALL_WORD = `requelwide${suffix}`;

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Dictionary E2E test project');
  // The seeded "project" user can see the project but not edit it.
  await addUserStakeholder(request, PROJECT_NAME, 'project',
    ['com.rreganjr.requel.project.Goal[Edit]']);
  await addProjectDictionaryWord(request, PROJECT_NAME, READONLY_WORD);
});

test.afterAll(async ({ request }) => {
  await removeInstallDictionaryWordByLemma(request, INSTALL_WORD);
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Project dictionary', () => {

  test('open from the left nav, add a word, remove it; the nav count follows', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    const sidebar = new SidebarPage(page);
    await page.goto('/');
    await sidebar.expectProjectInTree(PROJECT_NAME);
    await sidebar.expandProject(PROJECT_NAME);
    await sidebar.expectEntityGroup(PROJECT_NAME, /^Dictionary \(1\)$/);

    const listLoaded = page.waitForResponse(r => r.request().method() === 'GET'
      && r.url().includes('/dictionary') && r.status() === 200);
    await sidebar.projectNode(PROJECT_NAME).getByRole('treeitem')
      .filter({ hasText: /^Dictionary \(\d+\)$/ }).first().click();
    await page.waitForURL(`**/projects/${encodeURIComponent(PROJECT_NAME)}/dictionary`);
    await listLoaded;

    await page.getByTestId('project-dictionary-word').fill(PROJECT_WORD);
    await page.getByTestId('project-dictionary-add').click();
    await expect(page.getByTestId('project-dictionary-lemma').filter({ hasText: PROJECT_WORD }))
      .toBeVisible();
    await expect(page.getByTestId('project-dictionary-word')).toHaveValue('');
    await expect(page.getByTestId('dictionary-tab-words')).toHaveText(/Accepted words\s*2/);
    await sidebar.expectEntityGroup(PROJECT_NAME, /^Dictionary \(2\)$/);

    await page.getByRole('button', { name: `Remove ${PROJECT_WORD}` }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
    await expect(page.getByTestId('project-dictionary-lemma').filter({ hasText: PROJECT_WORD }))
      .toHaveCount(0);
    await expect(page.getByTestId('data-table-search')).toBeFocused();
    await sidebar.expectEntityGroup(PROJECT_NAME, /^Dictionary \(1\)$/);

    await page.close();
  });

  test('a word with a space is refused on the field', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await gotoAndWaitForGet(page, `/projects/${encodeURIComponent(PROJECT_NAME)}/dictionary`,
      r => r.url().includes('/dictionary'));
    await page.getByTestId('project-dictionary-word').fill('two words');
    await page.getByTestId('project-dictionary-add').click();
    await expect(page.getByTestId('project-dictionary-word-error'))
      .toHaveText('One word only, with no spaces.');
    await page.close();
  });

  test('a stakeholder without Project[Edit] sees the words but cannot change them', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await gotoAndWaitForGet(page, `/projects/${encodeURIComponent(PROJECT_NAME)}/dictionary`,
      r => r.url().includes('/dictionary'));
    await expect(page.getByTestId('project-dictionary-lemma').filter({ hasText: READONLY_WORD }))
      .toBeVisible();
    await expect(page.getByTestId('project-dictionary-add-form')).toHaveCount(0);
    await expect(page.getByTestId('project-dictionary-remove')).toHaveCount(0);
    await page.getByTestId('dictionary-tab-ignored').click();
    await expect(page.getByText('Nothing ignored')).toBeVisible();
    await page.close();
  });
});

test.describe('Ignored findings (#634)', () => {
  const IGNORED_PROJECT = `e2e-ignored-${nonce}`;
  const SOURCE_PROJECT = `${IGNORED_PROJECT}-source`;
  const URL_ = `/projects/${encodeURIComponent(IGNORED_PROJECT)}/dictionary`;

  test.beforeAll(async ({ request }) => {
    // CI has no WordNet, so the assistants find nothing there: the ignores come in with an import.
    await createProject(request, SOURCE_PROJECT, 'Ignored findings E2E test project');
    await createGoal(request, SOURCE_PROJECT, 'Open the gate', 'The gate opens quickly after the daily cap.');
    await createGoal(request, SOURCE_PROJECT, 'Settle the fare', 'The rider pays quickly up to the daily cap.');
    const xml = await exportProjectXml(request, SOURCE_PROJECT);
    const refs = [...xml.matchAll(/<goal [^>]*\bid="(\w+)"/g)].map(m => m[1]);
    expect(refs).toHaveLength(2);
    const ignored = refs.flatMap(ref => [
      `<ignoredFinding entityType="Goal" entityRef="${ref}" assistant="legacy-lexical-vague-word" findingType="vague-word" property="Text"
        keySuffix="vague-word:Text:quickly" subject="quickly" createdBy="admin"/>`,
      `<ignoredFinding entityType="Goal" entityRef="${ref}" assistant="legacy-lexical-glossary-term" findingType="glossary-term"
        keySuffix="glossary-term:daily cap" subject="daily cap" createdBy="admin"/>`]);
    const withIgnores = xml.replace(/<ignoredFindings\s*\/>/, `<ignoredFindings>${ignored.join('')}</ignoredFindings>`);
    expect(withIgnores).not.toBe(xml);
    await importProjectXml(request, withIgnores, IGNORED_PROJECT);
    await addUserStakeholder(request, IGNORED_PROJECT, 'project', []);
  });

  test.afterAll(async ({ request }) => {
    await deleteProject(request, IGNORED_PROJECT);
    await deleteProject(request, SOURCE_PROJECT);
  });

  test('stops one ignore, keeping the same wording ignored on another item', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(URL_);
    await page.getByTestId('dictionary-tab-ignored').click();
    await expect(page).toHaveURL(/\?tab=ignored$/);
    await page.getByTestId('data-table-search').fill('quickly');
    const rows = page.getByTestId('ignored-findings-row');
    await expect(rows).toHaveCount(2);

    // The item opens, and Back finds the list as it was.
    await rows.filter({ hasText: 'Settle the fare' }).getByTestId('ignored-findings-entity').click();
    await page.waitForURL(/\/goals\/GO-/);
    await page.goBack();
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId('data-table-search')).toHaveValue('quickly');

    const gate = rows.filter({ hasText: 'Open the gate' });
    await expect(gate).toContainText('Vague word');
    await expect(gate).toContainText('Goal · Text');
    await gate.getByRole('button', { name: 'Stop ignoring quickly on Open the gate' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('That item is checked again, and the finding returns if it still applies.');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(rows).toHaveCount(2);
    await gate.getByRole('button', { name: 'Stop ignoring quickly on Open the gate' }).click();
    await dialog.getByRole('button', { name: 'Stop ignoring' }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('Settle the fare');
    await expect(page.getByTestId('data-table-search')).toBeFocused();
    await page.close();
  });

  test('stopping a glossary term clears it in the whole project', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto(`${URL_}?tab=ignored&type=glossary-term`);
    const rows = page.getByTestId('ignored-findings-row').filter({ hasText: 'daily cap' });
    await expect(rows.first()).toContainText('Ignored in the whole project');
    await expect(rows).toHaveCount(2);
    await rows.first().getByTestId('ignored-findings-remove').locator('button').click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('Stop ignoring “daily cap” in the whole project?');
    await dialog.getByRole('button', { name: 'Stop ignoring' }).click();
    await expect(rows).toHaveCount(0);
    // The other ignores stay.
    await expect(page.getByTestId('ignored-findings-row').filter({ hasText: 'quickly' }).first()).toBeVisible();
    await page.close();
  });

  test('a stakeholder without Project[Edit] reads them in a narrow window', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${URL_}?tab=ignored`);
    await expect(page.getByTestId('ignored-findings-entity').first()).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('ignored-findings-remove')).toHaveCount(0);
    await page.close();
  });
});

test.describe('Installation dictionary', () => {

  test('admin adds and removes an installation word from the admin menu', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto('/');
    const listLoaded = page.waitForResponse(r => r.request().method() === 'GET'
      && r.url().includes('/api/admin/dictionary') && r.status() === 200);
    await page.getByTestId('sidebar-admin-dictionary').click();
    await page.waitForURL('**/dictionary');
    await listLoaded;
    await expect(page.getByRole('heading', { name: 'Installation dictionary' })).toBeVisible();

    await page.getByTestId('install-dictionary-word').fill(INSTALL_WORD);
    await page.getByTestId('install-dictionary-add').click();
    await expect(page.getByTestId('install-dictionary-lemma').filter({ hasText: INSTALL_WORD }))
      .toBeVisible();

    await page.getByRole('button', { name: `Remove ${INSTALL_WORD}` }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
    await expect(page.getByTestId('install-dictionary-lemma').filter({ hasText: INSTALL_WORD }))
      .toHaveCount(0);
    await page.close();
  });

  test('a project user has no admin link and is bounced from the page', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await page.goto('/dictionary');
    await expect(page).not.toHaveURL(/\/dictionary$/);
    await expect(page.getByTestId('sidebar-admin-dictionary')).toHaveCount(0);
    await page.close();
  });
});
