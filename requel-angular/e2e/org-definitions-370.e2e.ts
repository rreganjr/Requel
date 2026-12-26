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
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import { createProject, deleteProject, listProjectNames } from './fixtures/api-helper';

// #370: an admin customizes a bundled AI definition for an organization; a project of that
// organization sees it as the organization's, customizes it in turn, and reverting the project's
// copy brings the organization's back. AI being off doesn't matter: definitions are seeded and
// edited either way.

const STAMP = Date.now();
const ORGANIZATION = `E2E Org Defs ${STAMP}`;
const PROJECT_NAME = `e2e-org-defs-${STAMP}`;
const KEY = 'ai-review-goal';

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Organization definitions #370 e2e project',
    ORGANIZATION);
});

test.afterAll(async ({ request }) => {
  for (const name of await listProjectNames(request)) {
    if (name.startsWith(PROJECT_NAME)) {
      await deleteProject(request, name);
    }
  }
});

const source = (page: Page) => page.getByTestId(`definition-source-${KEY}`);

/** #638: reverts the copy from its comparison, agreeing to what the dialog says. */
async function revert(page: Page, to: string): Promise<void> {
  await page.getByTestId(`definition-compare-${KEY}`).click();
  await expect(page.getByTestId('compare-target').getByRole('heading', { level: 2 })).toContainText(to);
  await page.getByTestId('definition-revert').locator('button').click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText(`Revert to ${to.toLowerCase()} v`);
  await dialog.getByRole('button', { name: 'Revert' }).click();
}

test.describe('Organization AI definitions (#370)', () => {

  test('customize for the organization, then for a project, and revert each', async ({ adminContext }) => {
    const page = await adminContext.newPage();

    // Admin → Organizations → the organization's definitions
    await page.goto('/organizations');
    await page.getByTestId('data-table-search').fill(ORGANIZATION);
    await page.getByTestId(`organization-definitions-${ORGANIZATION}`).click();
    await expect(page.getByTestId('definitions-organization')).toContainText(ORGANIZATION);
    await expect(source(page)).toContainText('Bundled');

    // Customize the bundled goal review for the organization and change it
    await page.getByTestId(`definition-fork-${KEY}`).locator('button').click();
    await expect(page).toHaveURL(new RegExp(`/organizations/.+/definitions/${KEY}$`));
    await page.getByTestId('definition-instructions').fill('Organization goal rules for #370.');
    await page.getByTestId('definition-save').locator('button').click();
    await expect(page.getByTestId('definition-revert')).toBeVisible();

    // Another organization keeps the bundled one
    await page.goto('/organizations/Requel/definitions');
    await expect(source(page)).toContainText('Bundled');

    // The project sees it as the organization's; the list's address from before #638 still works
    await page.goto(`/projects/${encodeURIComponent(PROJECT_NAME)}/definitions`);
    await expect(page).toHaveURL(/\/assistants\?tab=definitions$/);
    await expect(source(page)).toHaveText(/Organization\s*v2/);

    // Customizing it there copies the organization's
    await page.getByTestId(`definition-fork-${KEY}`).locator('button').click();
    await expect(page.getByTestId('definition-instructions'))
      .toHaveValue('Organization goal rules for #370.');
    await page.getByTestId('definition-instructions').fill('Project goal rules for #370.');
    await page.getByTestId('definition-save').locator('button').click();
    await expect(page.getByTestId('definition-form')).toBeVisible();
    await page.getByTestId('definition-compare').click();
    await expect(page.getByTestId('compare-current')).toContainText('Project goal rules for #370.');
    await expect(page.getByTestId('compare-target')).toContainText('Organization goal rules for #370.');
    await page.getByTestId('definition-back').click();
    await expect(source(page)).toContainText('Project override');

    // Reverting the project's copy brings the organization's back
    await revert(page, 'Organization');
    await expect(source(page)).toHaveText(/Organization\s*v2/);

    // Reverting the organization's brings the bundled one back
    await page.goto(`/organizations/${encodeURIComponent(ORGANIZATION)}/definitions`);
    await expect(source(page)).toContainText('Organization override');
    await revert(page, 'Bundled');
    await expect(source(page)).toContainText('Bundled');
    await page.close();
  });
});
