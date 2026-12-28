import type { APIRequestContext, Browser, Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import {
  addUserStakeholder, createGoal, createNonUserStakeholder, createProject, createUser, deleteProject, editStakeholder, getStakeholder,
} from './fixtures/api-helper';
import { LoginPage } from './pages/LoginPage';
import { StakeholderListPage, StakeholderPage } from './pages/StakeholderPage';

// #631: the people with an account and those without one in one list, and a page for each with its
// details, its goals and, for someone with an account, what they can do in the project. The team and the
// permissions are saved separately, so neither save may undo the other, or what somebody else did.

const ts = Date.now();
const PROJECT = `e2e-stakeholder-page-${ts}`;
const enc = encodeURIComponent(PROJECT);
const PASSWORD = 'E2e-631-pw-1';
const FARES = `Keep fares accessible ${ts}`;
const CAP = `Honor the daily fare cap ${ts}`;
const key = (entity: string, type: string) => `com.rreganjr.requel.project.${entity}[${type}]`;
const urlOf = (id: number, tab?: string) => `/projects/${enc}/stakeholders/${id}${tab ? '?tab=' + tab : ''}`;
let people = 0;

/** A new project user on the Operations team, with these permissions. */
async function person(request: APIRequestContext, name: string, permissions: string[]): Promise<{ id: number; username: string; name: string }> {
  const username = `e2e-631-${ts}-${++people}`;
  const full = `${name} ${ts}`;
  await createUser(request, username, full, PASSWORD);
  const id = await addUserStakeholder(request, PROJECT, username, permissions);
  await editStakeholder(request, PROJECT, username, { teamName: 'Operations' });
  return { id, username, name: full };
}

const keysOf = async (request: APIRequestContext, id: number) => (await getStakeholder(request, PROJECT, id)).userDetails!.permissionKeys.sort();

/** Opens the stakeholder once its live updates are on, for a test that changes it from outside. */
async function openLive(page: Page, id: number, tab?: string): Promise<void> {
  const subscribed = page.waitForResponse(r => r.url().includes('/events/stream/subscriptions')
    && r.request().method() === 'POST' && r.request().postDataJSON().targetId === id && r.status() === 200);
  await page.goto(urlOf(id, tab));
  await subscribed;
}

async function signedIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  const login = new LoginPage(page);
  await login.goto();
  await login.login(username, PASSWORD);
  await login.expectRedirectedToDashboard();
  return page;
}

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT, 'Stakeholder page #631 e2e project');
  // Someone who can see the project and change nothing in it.
  await addUserStakeholder(request, PROJECT, 'project', []);
  await createGoal(request, PROJECT, FARES);
  await createGoal(request, PROJECT, CAP);
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT);
});

test.describe('Stakeholders (#631)', () => {

  test('each kind is added through the choice, with goals, and shows in the list with their count', async ({ adminContext, request }) => {
    const username = `e2e-631-new-${ts}`;
    await createUser(request, username, `Maya Chen ${ts}`, PASSWORD);
    const page = await adminContext.newPage();
    const list = new StakeholderListPage(page);
    const stakeholder = new StakeholderPage(page);

    await list.goto(PROJECT, '?type=user');
    await list.add('user');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a project user');
    await page.getByTestId('stakeholder-user').click();
    await page.getByRole('option', { name: `Maya Chen ${ts}` }).click();
    await stakeholder.team().fill('Operations');
    await stakeholder.box(key('UseCase', 'Edit')).check();
    await expect(stakeholder.included(key('Scenario', 'Edit'))).toBeVisible();
    await stakeholder.wizard.commitStep('EditUserStakeholder');
    await stakeholder.wizard.expectActiveStep('goals');
    await stakeholder.addGoal(FARES);
    await stakeholder.wizard.continueButton().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Maya Chen ${ts}`);
    await expect(page.getByTestId('stakeholder-username')).toHaveText(username);
    await expect(stakeholder.team()).toHaveValue('Operations');

    await list.goto(PROJECT, '?type=no-account');
    await list.add('no-account');
    await stakeholder.name().fill(`Transit operations ${ts}`);
    await stakeholder.text().fill('Station attendants and drivers.');
    await stakeholder.wizard.commitStep('EditNonUserStakeholder');
    await stakeholder.addGoal(FARES);
    await stakeholder.addGoal(CAP);
    await stakeholder.wizard.continueButton().click();
    await expect(page.getByTestId('stakeholder-type')).toHaveText('No linked account');

    await list.goto(PROJECT);
    const maya = list.row(`Maya Chen ${ts}`);
    await expect(maya.locator('td')).toHaveText([new RegExp(username), /^\s*SH-\w{6}\s*$/, 'Project user', 'Operations', '1', /Open stakeholder/]);
    await expect(list.row(`Transit operations ${ts}`).locator('td')).toHaveText(
      [/Transit operations/, /^\s*SH-\w{6}\s*$/, 'No linked account', '—', '2', /Open stakeholder/]);
    await page.close();
  });

  test('the list filters by type and text, and comes back as it was', async ({ adminContext, request }) => {
    const nina = await person(request, 'Nina Patel', []);
    const board = `Transit board ${ts}`;
    await createNonUserStakeholder(request, PROJECT, board);
    const page = await adminContext.newPage();
    const list = new StakeholderListPage(page);
    await list.goto(PROJECT);
    await list.showType('No linked account');
    await expect(page).toHaveURL(/type=no-account/);
    await expect(list.row(board)).toBeVisible();
    await expect(list.row(nina.name)).toHaveCount(0);
    await list.showType('Project users');
    await expect(list.row(board)).toHaveCount(0);

    // By email, which the list doesn't show.
    await page.getByPlaceholder('Filter stakeholders').fill(`${nina.username}@example`);
    await expect(page.locator('tr.dt-row')).toHaveCount(1);
    await list.row(nina.name).getByTestId('stakeholder-open').click();
    await expect(page.getByTestId('stakeholder-email')).toHaveText(`${nina.username}@example.com`);
    await new StakeholderPage(page).openTab('goals');
    await page.getByTestId('stakeholder-back').click();
    await expect(page).toHaveURL(/type=user/);
    await expect(page.getByPlaceholder('Filter stakeholders')).toHaveValue(`${nina.username}@example`);
    await expect(page.locator('tr.dt-row')).toHaveCount(1);
    await page.close();
  });

  test('the team and the permissions are two drafts, and each save commits only its own', async ({ adminContext, request }) => {
    const omar = await person(request, 'Omar Reyes', [key('Goal', 'Edit')]);
    const page = await adminContext.newPage();
    const stakeholder = new StakeholderPage(page);
    await openLive(page, omar.id);

    await stakeholder.team().fill('Not saved yet');
    await stakeholder.openTab('access');
    await expect(stakeholder.saveAccessButton()).toBeDisabled();
    await stakeholder.box(key('Goal', 'Delete')).check();
    await stakeholder.saveAccess();
    let saved = await getStakeholder(request, PROJECT, omar.id);
    expect(saved.userDetails!.teamName).toBe('Operations');
    expect(saved.userDetails!.permissionKeys.sort()).toEqual([key('Goal', 'Delete'), key('Goal', 'Edit')]);

    await stakeholder.box(key('Story', 'Edit')).check();
    await stakeholder.openTab('details');
    await expect(stakeholder.team()).toHaveValue('Not saved yet');
    await stakeholder.team().fill('Customer experience');
    await stakeholder.saveDetails();
    saved = await getStakeholder(request, PROJECT, omar.id);
    expect(saved.userDetails!.teamName).toBe('Customer experience');
    expect(saved.userDetails!.permissionKeys.sort()).toEqual([key('Goal', 'Delete'), key('Goal', 'Edit')]);
    await stakeholder.openTab('access');
    await expect(stakeholder.box(key('Story', 'Edit'))).toBeChecked();
    await expect(stakeholder.saveAccessButton()).toBeEnabled();

    // Leaving asks about it, whichever tab it is on.
    await stakeholder.openTab('goals');
    page.once('dialog', dialog => dialog.dismiss());
    await page.getByTestId('stakeholder-back').click();
    await expect(page.getByTestId('stakeholder-editor-panel-goals')).toBeVisible();

    await stakeholder.openTab('details');
    await stakeholder.team().fill('');
    await stakeholder.saveDetails();
    await expect(page.getByTestId('stakeholder-header-team')).toHaveCount(0);
    expect((await getStakeholder(request, PROJECT, omar.id)).userDetails!.teamName ?? null).toBeNull();
    await page.close();
  });

  test('a change made with only some item types showing leaves every other permission as it was', async ({ adminContext, request }) => {
    const before = [key('Goal', 'Edit'), key('Project', 'Edit'), key('Stakeholder', 'Edit'), key('ReportGenerator', 'Delete'),
      key('SolutionElement', 'Edit'), key('ModelRelationship', 'Edit'), key('AssistantDefinition', 'Edit')].sort();
    const ada = await person(request, 'Ada Flores', before);
    expect(await keysOf(request, ada.id)).toEqual(before);
    const page = await adminContext.newPage();
    const stakeholder = new StakeholderPage(page);
    await page.goto(urlOf(ada.id, 'access'));
    await expect(stakeholder.box(key('Project', 'Edit'))).toHaveCount(0);
    await expect(page.getByTestId('stakeholder-definition-risk')).toHaveCount(0);
    await stakeholder.box(key('Goal', 'Grant')).check();
    await stakeholder.saveAccess();
    expect(await keysOf(request, ada.id)).toEqual([...before, key('Goal', 'Grant')].sort());

    // One change here and one there go together, and the choice of item types is in the address.
    await stakeholder.box(key('Goal', 'Grant')).uncheck();
    await stakeholder.showItemTypes('Project');
    await expect(page).toHaveURL(/permissions=project/);
    await expect(stakeholder.box(key('Goal', 'Grant'))).toHaveCount(0);
    await expect(page.getByTestId('stakeholder-definition-risk')).toBeVisible();
    await stakeholder.box(key('ReportGenerator', 'Edit')).check();
    await stakeholder.saveAccess();
    expect(await keysOf(request, ada.id)).toEqual([...before, key('ReportGenerator', 'Edit')].sort());
    await page.reload();
    await expect(stakeholder.box(key('ReportGenerator', 'Edit'))).toBeChecked();
    await page.close();
  });

  test('a permission that comes with another says Included, with the reason', async ({ adminContext, request }) => {
    const lee = await person(request, 'Lee Okafor', []);
    const page = await adminContext.newPage();
    const stakeholder = new StakeholderPage(page);
    await page.goto(urlOf(lee.id, 'access'));
    await stakeholder.box(key('UseCase', 'Edit')).check();
    for (const entity of ['Scenario', 'Actor']) await expect(stakeholder.included(key(entity, 'Edit'))).toContainText('Included with Use case Edit');
    await expect(page.getByTestId('stakeholder-included-summary')).toContainText('Use case Edit includes editing actors and scenarios.');
    await page.getByTestId('stakeholder-permission-details-toggle').click();
    await expect(page.getByTestId('stakeholder-implied-notes')).toContainText('Editing a use case creates and edits its primary scenario.');
    await stakeholder.saveAccess();
    expect(await keysOf(request, lee.id)).toEqual(expect.arrayContaining([key('UseCase', 'Edit'), key('Scenario', 'Edit'), key('Actor', 'Edit')]));
    // It stays when what included it goes, and is a box again.
    await stakeholder.box(key('UseCase', 'Edit')).uncheck();
    await expect(stakeholder.box(key('Scenario', 'Edit'))).toBeChecked();
    await expect(stakeholder.box(key('Scenario', 'Edit'))).toBeEnabled();
    await page.close();
  });

  test('a save over permissions it has not heard of is refused, and saving again keeps both changes', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/EditUserStakeholder');
    const kim = await person(request, 'Kim Duarte', [key('Goal', 'Edit'), key('Story', 'Edit')]);
    const page = await adminContext.newPage();
    await page.route('**/api/events/stream**', route => route.abort());
    const stakeholder = new StakeholderPage(page);
    await page.goto(urlOf(kim.id, 'access'));
    await stakeholder.box(key('Goal', 'Delete')).check();
    // Someone else gives one permission and takes another away.
    await editStakeholder(request, PROJECT, kim.username, { permissionKeys: [key('Goal', 'Edit'), key('Actor', 'Edit')] });

    await stakeholder.saveAccessButton().click();
    await expect(stakeholder.error()).toContainText('nothing was saved. Your changes are still here');
    await expect(stakeholder.box(key('Goal', 'Delete'))).toBeChecked();
    await expect(stakeholder.box(key('Actor', 'Edit'))).toBeChecked();
    await expect(stakeholder.box(key('Story', 'Edit'))).not.toBeChecked();
    await stakeholder.saveAccess();
    await expect(stakeholder.error()).toHaveCount(0);
    const now = await keysOf(request, kim.id);
    expect(now).toEqual(expect.arrayContaining([key('Actor', 'Edit'), key('Goal', 'Delete'), key('Goal', 'Edit')]));
    expect(now).not.toContain(key('Story', 'Edit'));
    await page.close();
  });

  test('a change from elsewhere warns only about the draft it affects, and Reload keeps the other', async ({ adminContext, request }) => {
    const sam = await person(request, 'Sam Ito', [key('Goal', 'Edit')]);
    const page = await adminContext.newPage();
    const stakeholder = new StakeholderPage(page);
    await openLive(page, sam.id);
    await stakeholder.team().fill('Mine');
    // Their permissions changed, and nothing here is about those.
    await editStakeholder(request, PROJECT, sam.username, { permissionKeys: [key('Goal', 'Edit'), key('Story', 'Edit')] });
    await stakeholder.openTab('access');
    await expect(stakeholder.box(key('Story', 'Edit'))).toBeChecked();
    await expect(stakeholder.banner()).toHaveCount(0);

    await stakeholder.box(key('Goal', 'Delete')).check();
    await editStakeholder(request, PROJECT, sam.username, { teamName: 'Theirs' });
    await expect(stakeholder.banner()).toContainText('This stakeholder was changed elsewhere');
    await stakeholder.banner().getByRole('button', { name: 'Reload' }).click();
    await expect(stakeholder.banner()).toHaveCount(0);
    await expect(stakeholder.box(key('Goal', 'Delete'))).toBeChecked();
    await stakeholder.openTab('details');
    await expect(stakeholder.team()).toHaveValue('Theirs');
    await page.close();
  });

  test('a save that does not get through keeps what was ticked, and Retry sends it', async ({ adminContext, request }) => {
    const rae = await person(request, 'Rae Lindqvist', [key('Goal', 'Edit')]);
    const page = await adminContext.newPage();
    const stakeholder = new StakeholderPage(page);
    await page.goto(urlOf(rae.id, 'access'));
    await stakeholder.box(key('Goal', 'Delete')).check();
    await page.route('**/api/commands/EditUserStakeholder', route => route.abort());
    await stakeholder.saveAccessButton().click();
    await expect(stakeholder.error()).toBeVisible();
    await expect(stakeholder.box(key('Goal', 'Delete'))).toBeChecked();
    expect(await keysOf(request, rae.id)).toEqual([key('Goal', 'Edit')]);
    await page.unroute('**/api/commands/EditUserStakeholder');
    await stakeholder.error().getByRole('button', { name: 'Retry' }).click();
    await expect(stakeholder.saveAccessButton()).toBeDisabled();
    await expect(stakeholder.error()).toHaveCount(0);
    expect(await keysOf(request, rae.id)).toEqual([key('Goal', 'Delete'), key('Goal', 'Edit')]);
    await page.close();
  });

  test('someone who may grant a few permissions changes those, their own too, and then only reads', async ({ browser, request }) => {
    const mine = [key('Stakeholder', 'Edit'), key('Stakeholder', 'Grant'), key('Goal', 'Edit'), key('Goal', 'Grant')];
    const steward = await person(request, 'Ines Moreau', mine);
    const page = await signedIn(browser, steward.username);
    const stakeholder = new StakeholderPage(page);
    await page.goto(urlOf(steward.id, 'access'));
    await expect(stakeholder.box(key('Goal', 'Edit'))).toBeEnabled();
    await expect(stakeholder.box(key('Goal', 'Delete'))).toBeDisabled();
    await expect(stakeholder.box(key('Story', 'Edit'))).toBeDisabled();
    await expect(page.locator(`label[for="perm-${key('Goal', 'Delete')}"]`)).toContainText('it needs Goal Delete and Goal Grant');

    // Giving up Goal Grant locks the row at once.
    await stakeholder.box(key('Goal', 'Grant')).uncheck();
    await stakeholder.saveAccess();
    await expect(stakeholder.box(key('Goal', 'Edit'))).toBeDisabled();
    await stakeholder.showItemTypes('Project');
    await stakeholder.box(key('Stakeholder', 'Edit')).uncheck();
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditUserStakeholder') && r.ok()),
      stakeholder.saveAccessButton().click(),
    ]);
    await expect(page.getByTestId('stakeholder-save-access')).toHaveCount(0);
    await stakeholder.openTab('details');
    await expect(stakeholder.reader()).toBeVisible();
    await expect(page.getByTestId('stakeholder-team-name')).toHaveText('Operations');
    expect(await keysOf(request, steward.id)).toEqual([key('Goal', 'Edit'), key('Stakeholder', 'Grant')]);
    await page.context().close();
  });

  test('goals are added and removed for both kinds, and the count follows', async ({ adminContext, request }) => {
    const user = await person(request, 'Tom Abara', []);
    const group = await createNonUserStakeholder(request, PROJECT, `Riders ${ts}`);
    const page = await adminContext.newPage();
    const stakeholder = new StakeholderPage(page);
    for (const id of [user.id, group.id]) {
      await page.goto(urlOf(id, 'goals'));
      await expect(page.getByTestId('stakeholder-goals-empty')).toBeVisible();
      await stakeholder.addGoal(FARES);
      await stakeholder.addGoal(CAP);
      await expect(page.getByTestId('stakeholder-editor-count-goals')).toHaveText('2');
      await stakeholder.removeGoal(CAP);
      await expect(page.getByTestId('stakeholder-editor-count-goals')).toHaveText('1');
      await expect(page.getByTestId('stakeholder-add-goal').locator('button')).toBeFocused();
    }
    await stakeholder.goalRow(FARES).getByTestId('stakeholder-goal-link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(FARES);
    await page.close();
  });

  test('someone who cannot edit reads all of it, from an address for each tab, without any actions', async ({ projectContext, request }) => {
    const user = await person(request, 'Uma Castell', [key('Goal', 'Edit')]);
    const group = await createNonUserStakeholder(request, PROJECT, `Drivers ${ts}`);
    await editStakeholder(request, PROJECT, group.id, { text: 'They drive.\n\nThey also:\n  - open doors' });
    const page = await projectContext.newPage();
    const stakeholder = new StakeholderPage(page);
    await new StakeholderListPage(page).goto(PROJECT);
    await expect(page.getByTestId('stakeholder-add')).toHaveCount(0);

    await page.goto(urlOf(user.id));
    await expect(page.getByTestId('stakeholder-team-name')).toHaveText('Operations');
    await page.goto(urlOf(user.id, 'access'));
    await expect(stakeholder.box(key('Goal', 'Edit'))).toBeChecked();
    await expect(stakeholder.box(key('Goal', 'Edit'))).toBeDisabled();
    await page.goto(urlOf(group.id, 'goals'));
    await expect(page.getByTestId('stakeholder-goals-empty')).toBeVisible();
    // There is no Project access here, so its address shows the first tab.
    await page.goto(urlOf(group.id, 'access'));
    const paragraphs = stakeholder.reader().locator('.rq-prose p');
    await expect(paragraphs).toHaveCount(2);
    expect(await paragraphs.nth(1).evaluate((p: HTMLElement) => p.innerText)).toBe('They also:\n  - open doors');
    await page.getByTestId('stakeholder-view-goals').click();
    await expect(page.getByTestId('stakeholder-editor-panel-goals')).toBeVisible();
    for (const id of ['stakeholder-edit-form', 'stakeholder-save', 'stakeholder-save-access', 'stakeholder-delete', 'stakeholder-add-goal']) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }
    await page.close();
  });

  test('with the keyboard, in a narrow window', async ({ adminContext, request }) => {
    const user = await person(request, 'Vera Kowalczyk', [key('Goal', 'Edit')]);
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 390, height: 844 });
    const fits = async (what: string) =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth), what).toBeLessThanOrEqual(390);

    await new StakeholderListPage(page).goto(PROJECT);
    await fits('the list');
    await page.getByTestId('stakeholder-add').locator('button').focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Add stakeholder' });
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // Both ways to add one: the steps go above the fields, which stay in the window.
    const stakeholder = new StakeholderPage(page);
    for (const [route, field] of [['new-user', stakeholder.team()], ['new-nonuser', stakeholder.text()]] as const) {
      await page.goto(`/projects/${enc}/stakeholders/${route}`);
      for (const part of [field, stakeholder.wizard.continueButton()]) {
        const at = (await part.boundingBox())!;
        expect(at.x + at.width, route).toBeLessThanOrEqual(390);
      }
    }

    await page.goto(urlOf(user.id));
    for (const [tab, panel] of [['access', 'stakeholder-permissions'], ['goals', 'stakeholder-goals'], ['details', 'stakeholder-edit-form']]) {
      await page.getByTestId(`stakeholder-editor-tab-${tab}`).focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId(panel)).toBeVisible();
      await fits(tab);
    }
    await page.goto(urlOf(user.id, 'access'));
    await stakeholder.box(key('Goal', 'Delete')).focus();
    await page.keyboard.press('Space');
    await expect(stakeholder.box(key('Goal', 'Delete'))).toBeChecked();
    // Scrolled sideways, each row still says what it is, under a head that stays on top.
    const approve = stakeholder.box(key('GlossaryTerm', 'Approve'));
    await approve.scrollIntoViewIfNeeded();
    const label = (await page.getByTestId('stakeholder-permission-row-GlossaryTerm').locator('th').boundingBox())!;
    expect(label.x).toBeGreaterThanOrEqual(0);
    await stakeholder.saveAccessButton().focus();
    await page.keyboard.press('Enter');
    await expect(stakeholder.saveAccessButton()).toBeDisabled();
    await expect.poll(() => keysOf(request, user.id)).toEqual([key('Goal', 'Delete'), key('Goal', 'Edit')]);
    await page.close();
  });
});
