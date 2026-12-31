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
import { readFileSync } from 'node:fs';
import * as path from 'path';
import { test, expect } from './fixtures/auth';
import { loadDomain } from './fixtures/api-helper';

// #514: a system administrator loads a domain file; any project user can browse it from the
// sidebar: the catalog, then a preview of its starter items and its questions (#644). Browse-only.

const KEY = 'e2e-domain-514';

test.beforeAll(async ({ request }) => {
  const result = await loadDomain(request,
    readFileSync(path.resolve(process.cwd(), 'e2e', 'fixtures', 'domain-514.xml'), 'utf-8'));
  expect(['LOADED', 'UNCHANGED']).toContain((result['entity'] as { outcome: string }).outcome);
});

test.describe('Domains (#514)', () => {

  test('a project user browses a domain and its questions', async ({ projectContext }) => {
    const page = await projectContext.newPage();
    await page.goto('/');
    await page.getByTestId('sidebar-domains').click();
    await expect(page).toHaveURL(/\/domains$/);
    await page.getByRole('textbox', { name: 'Filter domains' }).fill('514');
    await expect(page).toHaveURL(/\/domains\?q=514$/);
    const card = page.getByTestId(`domain-${KEY}`);
    await expect(card).toContainText('Version 1');
    await expect(card).toContainText('4 starter items');
    await expect(card).toContainText('1 initial question');

    await page.getByTestId(`domain-link-${KEY}`).click();
    await expect(page).toHaveURL(new RegExp(`/domains/${KEY}\\?q=514$`));
    await expect(page.getByTestId('domain-view')).toContainText('E2E Domain 514');
    await expect(page.getByTestId('domain-base-goals')).toContainText('Pages load fast');
    await expect(page.getByTestId('domain-base-goals')).not.toContainText('Keep the server patched');

    await page.getByTestId('domain-tab-questions').click();
    const view = page.getByTestId('domain-view');
    await expect(view).toContainText('Is this self-hosted, or built on a site builder?');
    await view.getByRole('button', { name: 'Self-hosted', exact: true }).click();
    await expect(view).toContainText('Who patches the server?');
    await view.getByRole('button', { name: 'A site builder', exact: true }).click();
    await expect(view).toContainText('Live within the site builder plan');
    await expect(view).toContainText('constraint');
    await expect(view).not.toContainText('Who patches the server?');

    await page.reload();
    await expect(page.getByTestId('domain-tab-questions')).toHaveAttribute('aria-selected', 'true');
    await page.getByTestId('domain-back').click();
    await expect(page).toHaveURL(/\/domains\?q=514$/);
    await expect(page.getByTestId(`domain-${KEY}`)).toBeVisible();
  });

  test('an unknown key says so', async ({ projectContext, apiErrors }) => {
    apiErrors.expect(404, '/api/domains/');
    const page = await projectContext.newPage();
    await page.goto('/domains/no-such-domain-514');
    await expect(page.getByTestId('domain-error')).toContainText('No domain has the key');
  });
});
