/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
import type { Browser, Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import { createProject, createUser, deleteProject } from './fixtures/api-helper';
import { LoginPage } from './pages/LoginPage';
import { UserEditorPage, UserListPage } from './pages/UserEditorPage';

// #641: the Admin pages and My account. Each address is the one it had before, so links to them still work.

const STAMP = Date.now();
const PROJECT = `e2e-repair-${STAMP}`;
const CATEGORY = `e2e-phase-${STAMP}`;
const PASSWORD = 'e2eAccount641!';

const ADMIN_PAGES = [
  ['users', '/users', 'Users'],
  ['global-tags', '/global-tags', 'Tags'],
  ['dictionary', '/dictionary', 'Installation dictionary'],
  ['organizations', '/organizations', 'Organizations'],
  ['maintenance', '/maintenance', 'Maintenance'],
] as const;

const heading = (page: Page) => page.locator('main').getByRole('heading', { level: 1 });
const crumbs = (page: Page) => page.locator('app-breadcrumb');
const button = (page: Page, testid: string) => page.getByTestId(testid).locator('button');

async function signIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  const login = new LoginPage(page);
  await login.goto();
  await login.login(username, PASSWORD);
  await login.expectRedirectedToDashboard();
  return page;
}

/** The ⋯ menu of a row, by what the row is called. */
async function rowAction(page: Page, name: string, action: string): Promise<void> {
  await page.getByRole('button', { name: `Actions for ${name}` }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

test.describe('Admin and My account (#641)', () => {

  test('an administrator reaches each Admin page from the sidebar, at the address it had', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto('/');
    for (const [link, address, title] of ADMIN_PAGES) {
      await page.getByTestId(`sidebar-admin-${link}`).click();
      await expect(page).toHaveURL(address);
      await expect(heading(page)).toHaveText(title);
      await expect(page.getByTestId(`sidebar-admin-${link}`)).toHaveAttribute('aria-current', 'page');
      await expect(crumbs(page)).toContainText('Admin');
    }
    await page.goto('/tag-categories');
    await expect(page.getByTestId('tags-tab-categories')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('sidebar-admin-global-tags')).toHaveAttribute('aria-current', 'page');
    await page.getByTestId('tags-tab-tags').click();
    await expect(page).toHaveURL('/global-tags');
    await page.goBack();
    await expect(page).toHaveURL('/tag-categories');
    await expect(page.getByTestId('tags-tab-categories')).toHaveAttribute('aria-current', 'page');
    await page.close();
  });

  test('anyone else has My account without API access, and none of the Admin pages', async ({ browser, request }) => {
    const username = `e2e-641-user-${STAMP}`;
    await createUser(request, username, 'Nina E2E', PASSWORD);
    const page = await signIn(browser, username);
    await page.getByTestId('account-menu').click();
    await page.getByRole('menuitem', { name: 'My account' }).click();
    await expect(page).toHaveURL('/account');
    await expect(heading(page)).toHaveText('My account');
    await expect(page.getByTestId('account-tab-api-access')).toHaveCount(0);
    await page.getByTestId('account-tab-preferences').click();
    await expect(page).toHaveURL('/settings');
    await page.goto('/account/api-access');
    await expect(page).toHaveURL('/account');
    for (const [, address] of [...ADMIN_PAGES, ['', '/tag-categories', '']]) {
      await page.goto(address);
      await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible();
      await expect(page).toHaveURL('/');
    }
    await expect(page.getByTestId('sidebar-admin-users')).toHaveCount(0);

    await page.getByTestId('account-menu').click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.context().close();
  });

  test('a user is granted API access on the Roles tab, and uses it', async ({ adminContext, browser, request, apiErrors }) => {
    apiErrors.expect(401, '/api/auth/me');
    const username = `e2e-641-api-${STAMP}`;
    await createUser(request, username, `Avery ${STAMP}`, PASSWORD);

    // Opened from a filtered list, which it goes back to.
    const page = await adminContext.newPage();
    const users = new UserListPage(page);
    await users.goto();
    await page.getByTestId('user-list-role').click();
    await page.getByRole('option', { name: 'Project user' }).click();
    await users.clickUser(username);
    await expect(crumbs(page)).toContainText(`Avery ${STAMP}`);
    const editor = new UserEditorPage(page);
    await editor.openTab('roles');
    await page.getByTestId('user-permission-manageApiTokens').click();
    // The change is kept while another tab is open, and one Save sends it all.
    await editor.openTab('details');
    await page.locator('#phone').fill('617-555-0641');
    await editor.save();
    await page.getByTestId('user-back').click();
    await expect(page).toHaveURL(url => url.pathname === '/users' && url.searchParams.get('role') === 'ProjectUserRole'
      && url.searchParams.get('q') === username);
    await page.close();

    const own = await signIn(browser, username);
    await own.goto('/account');
    await own.getByTestId('account-tab-api-access').click();
    await expect(own).toHaveURL('/account/api-access');
    await expect(own.getByTestId('pat-empty')).toBeVisible();
    await own.getByTestId('pat-new').click();
    await expect(own.getByTestId('pat-name')).toBeFocused();
    await own.getByTestId('pat-name').fill('e2e token');
    await own.getByTestId('pat-create').click();
    const secret = (await own.getByTestId('pat-plaintext').textContent())!.trim();
    expect(secret.length).toBeGreaterThan(20);
    // The token works, is shown this once, and can be revoked.
    const me = () => request.get('/api/auth/me', { headers: { Authorization: `Bearer ${secret}` } });
    expect((await me()).ok()).toBe(true);
    await own.getByTestId('pat-done').click();
    await expect(own.getByTestId('pat-row')).toHaveCount(1);
    await own.reload();
    await expect(own.getByTestId('pat-row')).toContainText('e2e token');
    expect(await own.locator('body').innerText()).not.toContain(secret);
    await own.getByTestId('pat-row').getByRole('button', { name: 'Revoke' }).click();
    await expect(own.getByTestId('pat-row')).toContainText('REVOKED');
    expect((await me()).status()).toBe(401);
    await own.context().close();
  });

  test('a save goes to the first tab with something to put right', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto('/users/new');
    await page.locator('#username').fill(`e2e-641-invalid-${STAMP}`);
    await page.locator('#name').fill('Not saved');
    await page.locator('#email').fill('not-an-email');
    const editor = new UserEditorPage(page);
    await editor.openTab('password');
    await button(page, 'user-save').click();
    await expect(page.locator('#email')).toBeFocused();
    await expect(page.getByTestId('user-tab-details')).toHaveAttribute('aria-current', 'page');
    page.once('dialog', dialog => dialog.accept());
    await page.getByTestId('user-cancel').click();
    await expect(page).toHaveURL('/users');
    await page.close();
  });

  test('a category with rules, a tag that follows them, and both deleted again', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto('/tag-categories');
    await button(page, 'tag-category-new').click();
    let dialog = page.getByRole('dialog', { name: 'New tag category' });
    // The dialog puts the focus there once it is open, and would take it from another field.
    await expect(dialog.getByTestId('tag-category-name')).toBeFocused();
    await dialog.getByTestId('tag-category-name').fill(`E2E Phase ${STAMP}`);
    await expect(dialog).toContainText(`Saved as ${CATEGORY}.`);
    await dialog.getByLabel('One value per item').check();
    await dialog.getByTestId('tag-category-values').fill('Planned');
    await dialog.getByTestId('tag-category-values').press('Enter');
    await dialog.getByTestId('tag-category-values').fill('In progress');
    await button(page, 'tag-category-save').click();
    await expect(dialog).toHaveCount(0);
    await page.getByTestId('data-table-search').fill(CATEGORY);
    const row = page.getByTestId('tag-category-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('One per item');
    await expect(row).toContainText('in-progress');

    // Edited in place: the name stays and the rules change.
    await rowAction(page, CATEGORY, 'Edit');
    dialog = page.getByRole('dialog', { name: 'Edit tag category' });
    await expect(dialog.getByTestId('tag-category-name')).toHaveJSProperty('readOnly', true);
    await dialog.getByRole('button', { name: 'Remove in-progress' }).click();
    await button(page, 'tag-category-save').click();
    await expect(row).not.toContainText('in-progress');
    await expect(page.getByRole('button', { name: `Actions for ${CATEGORY}` })).toBeFocused();

    await page.getByTestId('tags-tab-tags').click();
    await button(page, 'global-tag-new').click();
    dialog = page.getByRole('dialog', { name: 'New global tag' });
    await expect(dialog.getByTestId('global-tag-category')).toBeFocused();
    await dialog.getByTestId('global-tag-category').fill(CATEGORY);
    await dialog.getByTestId('global-tag-value').fill('Delivered');
    await button(page, 'global-tag-create').click();
    await expect(page.getByTestId('global-tag-dialog-error')).toContainText('allows only planned');
    await dialog.getByTestId('global-tag-value').fill('Planned');
    await dialog.getByTestId('global-tag-value').press('Enter');
    await expect(dialog).toHaveCount(0);
    await page.getByTestId('data-table-search').fill(CATEGORY);
    await expect(page.getByTestId('global-tag-name')).toHaveText(`${CATEGORY}=planned`);

    await rowAction(page, `${CATEGORY}=planned`, 'Delete tag');
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('in every project');
    await confirm.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByTestId('global-tag-name')).toHaveCount(0);
    await page.getByTestId('tags-tab-categories').click();
    await page.getByTestId('data-table-search').fill(CATEGORY);
    await rowAction(page, CATEGORY, 'Delete');
    await confirm.getByRole('button', { name: 'Delete' }).click();
    await expect(row).toHaveCount(0);
    await page.close();
  });

  test('an organization\'s AI definitions go back to the list as it was', async ({ adminContext }) => {
    const page = await adminContext.newPage();
    await page.goto('/organizations?q=e2e%20test%20org');
    // The users these tests make have it.
    await page.getByTestId('organization-definitions-E2E Test Org').click();
    await expect(page.getByTestId('definitions-organization')).toContainText('E2E Test Org');
    await expect(crumbs(page)).toContainText('Organizations');
    await page.getByTestId('organization-definitions-back').click();
    await expect(page).toHaveURL(url => url.pathname === '/organizations' && url.searchParams.get('q') === 'e2e test org');
    await page.close();
  });

  test('a repair is for the project named, and for all of them only when that is confirmed', async ({ adminContext, request }) => {
    await createProject(request, PROJECT, 'Repair #641 e2e project');
    const page = await adminContext.newPage();
    try {
      const sent: unknown[] = [];
      page.on('request', r => { if (r.url().includes('/api/commands/')) sent.push(r.postDataJSON()); });
      await page.goto('/maintenance');
      await button(page, 'repair-run').click();
      await expect(page.getByTestId('field-error')).toHaveText('Enter the name of the project to repair.');
      await page.getByTestId('repair-project-name').fill(PROJECT);
      await button(page, 'repair-run').click();
      await expect(page.getByTestId('repair-result-scope')).toHaveText(PROJECT);
      await expect(page.getByTestId('repair-scanned')).toHaveText('1');

      await page.getByLabel('All projects').check();
      await button(page, 'repair-run').click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('Requel will scan every project');
      await button(page, 'repair-cancel').click();
      await expect(dialog).toHaveCount(0);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ projectName: PROJECT });
    } finally {
      await page.close();
      await deleteProject(request, PROJECT);
    }
  });
});
