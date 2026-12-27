import type { Browser, Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import { addUserStakeholder, createGoal, createProject, createUser, deleteProject } from './fixtures/api-helper';
import { LoginPage } from './pages/LoginPage';
import { SettingsPage } from './pages/SettingsPage';
import { SidebarPage } from './pages/SidebarPage';

// #678: Maximum projects and Hide inactive projects after, on My account, decide what the sidebar lists. The user
// here is in five projects and no others, and every change to them is made by someone else, the administrator.

const ts = Date.now();
const USERNAME = `e2e-678-${ts}`;
const PASSWORD = 'e2e-password-678';
const [ALPHA, BRAVO, CHARLIE, DELTA, ECHO] = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'].map(n => `e2e-678-${n}-${ts}`);
const PROJECTS = [ALPHA, BRAVO, CHARLIE, DELTA, ECHO];

/** The audit log keeps whole seconds, so changes further apart than that have an order. */
const nextSecond = () => new Promise(resolve => setTimeout(resolve, 1_100));

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  await createUser(request, USERNAME, 'Sidebar Reader', PASSWORD);
  // Charlie changed last, and then Alpha, Echo, Delta and Bravo.
  for (const name of [BRAVO, DELTA, ECHO, ALPHA, CHARLIE]) {
    await createProject(request, name, 'Sidebar #678 e2e project');
    await addUserStakeholder(request, name, USERNAME, []);
    await nextSecond();
  }
});

test.afterAll(async ({ request }) => {
  for (const name of PROJECTS) await deleteProject(request, name);
});

async function signIn(browser: Browser): Promise<{ page: Page; sidebar: SidebarPage; settings: SettingsPage }> {
  const page = await (await browser.newContext()).newPage();
  const login = new LoginPage(page);
  await login.goto();
  await Promise.all([
    // Open before a test changes something, or the sidebar isn't told.
    page.waitForResponse(r => /\/events\/stream(\?|$)/.test(r.url()) && r.status() === 200),
    login.login(USERNAME, PASSWORD),
  ]);
  await login.expectRedirectedToDashboard();
  return { page, sidebar: new SidebarPage(page), settings: new SettingsPage(page) };
}

test('the maximum changes the sidebar as it is saved, and Show all opens the full list', async ({ browser }) => {
  const { page, sidebar, settings } = await signIn(browser);
  await sidebar.expectProjects([CHARLIE, ALPHA, ECHO, DELTA, BRAVO]);
  await expect(sidebar.showAll()).toHaveCount(0);

  await settings.goto();
  await page.evaluate(() => { (window as unknown as { samePage: boolean }).samePage = true; });
  await settings.fillProjectLimit(2);
  await settings.save();
  await sidebar.expectProjects([CHARLIE, ALPHA]);
  await expect(sidebar.showAll()).toHaveText('Show all (5)');

  await sidebar.showAll().click();
  await expect(page).toHaveURL(/\/projects$/);
  const rows = page.locator('main tr.dt-row');
  await expect(rows).toHaveCount(5);
  for (const [i, name] of PROJECTS.entries()) await expect(rows.nth(i)).toContainText(name);
  expect(await page.evaluate(() => (window as unknown as { samePage?: boolean }).samePage)).toBe(true);
  await page.context().close();
});

test('someone else\'s change moves a project to the top', async ({ browser, request }) => {
  const { page, sidebar } = await signIn(browser);
  await sidebar.expectProjects([CHARLIE, ALPHA]);
  await createGoal(request, DELTA, `Changed ${ts}`);
  await sidebar.expectProjects([DELTA, CHARLIE]);
  await page.context().close();
});

test('the open project stays, on any of its pages', async ({ browser }) => {
  const { page, sidebar } = await signIn(browser);
  await page.goto(`/projects/${BRAVO}`);
  await sidebar.expectProjects([DELTA, CHARLIE, BRAVO]);
  await expect(sidebar.projectNode(BRAVO)).toHaveAttribute('aria-selected', 'true');
  await page.goto(`/projects/${BRAVO}/traceability`);
  await sidebar.expectProjects([DELTA, CHARLIE, BRAVO]);
  await sidebar.showAll().click();
  await sidebar.expectProjects([DELTA, CHARLIE]);
  await page.context().close();
});

test('an inactive project is left out until Always show, and the defaults are 10 projects and 3 months', async ({ browser }) => {
  const { page, sidebar, settings } = await signIn(browser);
  // Nothing can be made to have happened months ago through the API, so the answer is changed on its way.
  await page.route(/\/api\/projects$/, async route => {
    const response = await route.fetch();
    const projects = await response.json() as { name: string; lastActivityAt: string }[];
    const old = new Date();
    old.setMonth(old.getMonth() - 5);
    for (const p of projects) if (p.name === ECHO) p.lastActivityAt = old.toISOString();
    await route.fulfill({ response, json: projects });
  });
  await settings.goto();
  await settings.fillProjectLimit(20);
  await settings.selectStaleness('Always show');
  await settings.save();
  await sidebar.expectProjects([DELTA, CHARLIE, ALPHA, BRAVO, ECHO]);
  await expect(sidebar.showAll()).toHaveCount(0);

  await settings.resetToDefaults();
  await settings.expectProjectLimit(10);
  await settings.expectStaleness('3 months');
  await sidebar.expectProjects([DELTA, CHARLIE, ALPHA, BRAVO]);
  await expect(sidebar.showAll()).toHaveText('Show all (5)');
  await page.context().close();
});
