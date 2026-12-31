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
import type { APIRequestContext, Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import { addDomain, createProject, deleteProject, loadDomain } from './fixtures/api-helper';

// #646: a system administrator edits a loaded domain as a draft and publishes it as its next version.

/** A domain of this test's own: publishing changes it, and the version it has can't be loaded again. */
async function load(request: APIRequestContext, key: string, version = 1, change = (xml: string) => xml): Promise<void> {
  const xml = readFileSync(path.resolve(process.cwd(), 'e2e', 'fixtures', 'domain-514.xml'), 'utf-8')
    .replace(/(<domain [^>]*key=)"[^"]*"/, `$1"${key}"`).replace(/(<domain [^>]*version=)"[^"]*"/, `$1"${version}"`)
    .replace(/<name>[^<]*<\/name>/, `<name>${key}</name>`);
  await loadDomain(request, change(xml));
}

async function choose(page: Page, select: string, option: string): Promise<void> {
  await page.getByTestId(select).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function saved(page: Page, click: () => Promise<void>): Promise<void> {
  const [response] = await Promise.all([page.waitForResponse(r => r.url().includes('/api/commands/SaveDomainDraft')), click()]);
  expect(response.ok()).toBe(true);
}

test.describe('Editing a domain (#646)', () => {

  test('an edited draft is previewed, published, and what projects then get', async ({ adminContext, projectContext, request }) => {
    const key = `e2e-edit-646-${Date.now()}`;
    await load(request, key);
    const page = await adminContext.newPage();
    await page.goto(`/domains/${key}`);
    await page.getByTestId('domain-edit').click();
    await expect(page.getByTestId('draft-version')).toHaveText('Version 2 draft');
    await page.getByTestId('draft-description').fill('For a site with workshops.');

    // a starter item
    await page.getByTestId('draft-tab-items').click();
    await page.getByTestId('draft-item-add').click();
    await choose(page, 'draft-item-type', 'Stakeholder without an account');
    await page.getByTestId('draft-item-name').fill('Workshop Lead');
    await page.getByTestId('draft-item-save').click();
    await expect(page.getByTestId('draft-items')).toContainText('Workshop Lead');

    // a question whose Yes adds a new goal and one the domain has, and raises a follow-up
    await page.getByTestId('draft-tab-questions').click();
    await page.getByTestId('draft-question-add').click();
    await page.getByTestId('draft-question-yes-no').check();
    await page.getByTestId('draft-question-continue').click();
    await page.getByTestId('draft-question-text').fill('Are there workshops?');
    await choose(page, 'draft-severity', 'High');
    await page.getByTestId('draft-answer-create').click();
    await page.getByTestId('draft-item-name').fill('Take bookings');
    await page.getByTestId('draft-item-constraint').check();
    await page.getByTestId('draft-item-save').click();
    await page.getByTestId('draft-answer-choose').click();
    await page.getByTestId('draft-picker').getByRole('checkbox', { name: /Pages load fast/ }).check();
    await page.getByTestId('draft-picker-add').click();
    await page.getByTestId('draft-follow-up-add').click();
    await page.getByTestId('draft-question-continue').click();
    await expect(page.getByTestId('draft-question-text')).toHaveValue('');
    await page.getByTestId('draft-question-text').fill('How often?');
    await page.getByTestId('draft-answer-text').fill('Weekly');
    await page.getByTestId('draft-answer-2').click();
    await page.getByTestId('draft-answer-text').fill('Now and then');
    await saved(page, () => page.getByTestId('draft-question-save').click());
    await expect(page.getByTestId('draft-questions')).toContainText('Follow-up for Yes');

    await page.reload();
    await expect(page.getByTestId('draft-questions')).toContainText('How often?');
    await expect(page.getByTestId('draft-saved')).toContainText('by admin');
    await page.getByTestId('draft-preview').click();
    await expect(page.getByTestId('domain-version')).toHaveText('Version 2');
    await page.getByTestId('domain-tab-questions').click();
    await page.getByTestId('domain-questions').getByRole('button', { name: 'Are there workshops?' }).click();
    await page.getByTestId('domain-draft-preview').getByRole('button', { name: 'Yes', exact: true }).click();
    await expect(page.getByTestId('domain-draft-preview')).toContainText('Take bookings');
    const reader = await projectContext.newPage();
    await reader.goto(`/domains/${key}`);
    await expect(reader.getByTestId('domain-version')).toHaveText('Version 1');
    await expect(reader.getByTestId('domain-edit')).toHaveCount(0);

    await page.getByTestId('draft-preview-back').click();
    await page.getByTestId('draft-review').click();
    const changes = page.getByTestId('draft-review-changes');
    await expect(changes).toContainText('The description changed.');
    await expect(changes).toContainText('New answer “Yes”, which adds Take bookings, Pages load fast.');
    await expect(changes).toContainText('No longer a starter item. It comes with an answer.');
    await page.getByTestId('draft-publish').click();
    await expect(page).toHaveURL(new RegExp(`/domains/${key}$`));
    await expect(page.getByTestId('domain-published')).toHaveText('Version 2 is published.');
    await reader.reload();
    await expect(reader.getByTestId('domain-version')).toHaveText('Version 2');
    await expect(reader.getByTestId('domain-base-goals')).toHaveCount(0);

    const project = `E2E Domain Edit 646 ${Date.now()}`;
    await createProject(request, project, '');
    try {
      await addDomain(request, project, key);
      await page.goto(`/projects/${encodeURIComponent(project)}/stakeholders`);
      await expect(page.getByText('Workshop Lead')).toBeVisible();
      await page.goto(`/projects/${encodeURIComponent(project)}/open-issues`);
      await expect(page.getByText('Are there workshops?')).toBeVisible();
    } finally {
      await deleteProject(request, project).catch(() => undefined);
    }
    await page.close();
    await reader.close();
  });

  test('an answer a project is still asked about needs a decision', async ({ adminContext, request }) => {
    const key = `e2e-asked-646-${Date.now()}`;
    const project = `E2E Domain Asked 646 ${Date.now()}`;
    await load(request, key, 1, xml => xml.replace(/<option( id="[^"]*")?>\s*<text>Self-hosted/, '<option id="o-self"><text>Self-hosted'));
    await createProject(request, project, '');
    const page = await adminContext.newPage();
    try {
      await addDomain(request, project, key);
      await page.goto(`/domains/${key}/edit?tab=questions`);
      await page.getByTestId('draft-questions').getByRole('link', { name: /^Edit: Is this self-hosted/ }).click();
      await page.getByTestId('draft-answer-text').fill('On our own server');
      await saved(page, () => page.getByTestId('draft-question-save').click());
      await page.getByTestId('draft-review').click();
      const affected = page.getByTestId('draft-affected-0');
      await expect(affected).toContainText('It now says “On our own server”. It\'s open in one project.');
      await expect(page.getByTestId('draft-publish').getByRole('button')).toBeDisabled();
      await affected.getByTestId('draft-keep').check();
      await page.getByTestId('draft-publish').click();
      await expect(page.getByTestId('domain-published')).toBeVisible();
    } finally {
      await deleteProject(request, project).catch(() => undefined);
      await page.close();
    }
  });

  test('two administrators, and an upload, don\'t overwrite each other', async ({ adminContext, request, apiErrors }) => {
    apiErrors.expect(409, '/api/commands/SaveDomainDraft');
    const key = `e2e-two-646-${Date.now()}`;
    await load(request, key);
    const mine = await adminContext.newPage();
    const theirs = await adminContext.newPage();
    for (const page of [mine, theirs]) {
      await page.goto(`/domains/${key}/edit`);
      await expect(page.getByTestId('draft-name')).toHaveValue(key);
    }
    await theirs.getByTestId('draft-description').fill('Theirs');
    await saved(theirs, () => theirs.getByTestId('draft-save').click());
    await mine.getByTestId('draft-description').fill('Mine');
    await mine.getByTestId('draft-save').click();
    await expect(mine.getByTestId('draft-stale')).toBeVisible();
    await mine.getByTestId('draft-use-theirs').click();
    await expect(mine.getByTestId('draft-description')).toHaveValue('Theirs');

    await load(request, key, 2);
    await mine.getByTestId('draft-description').fill('Mine again');
    await saved(mine, () => mine.getByTestId('draft-review').click());
    await expect(mine.getByTestId('draft-outdated')).toContainText('Version 2 was loaded after this draft was started.');
    await expect(mine.getByTestId('draft-publish').getByRole('button')).toBeDisabled();
    await mine.getByTestId('draft-rebase').click();
    await expect(mine.getByTestId('draft-outdated')).toHaveCount(0);
    await mine.getByTestId('draft-publish').click();
    await expect(mine.getByTestId('domain-version')).toHaveText('Version 3');
    await mine.close();
    await theirs.close();
  });

  test('leaving with unsaved changes asks, and the keyboard is enough in a narrow window', async ({ adminContext, request }) => {
    const key = `e2e-keys-646-${Date.now()}`;
    await load(request, key);
    const page = await adminContext.newPage();
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`/domains/${key}/edit`);
    await page.getByTestId('draft-tab-details').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('draft-tab-questions')).toBeFocused();
    await expect(page.getByTestId('draft-questions')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('draft-question-add').getByRole('button')).toBeFocused();
    await page.keyboard.press('Enter');
    await page.getByTestId('draft-question-choice').focus();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('draft-question-yes-no')).toBeChecked();
    await page.getByTestId('draft-question-continue').getByRole('button').press('Enter');
    await page.getByTestId('draft-question-text').fill('Is it narrow?');
    await page.getByTestId('draft-answer-create').getByRole('button').press('Enter');
    await expect(page.getByTestId('draft-item-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('draft-item-dialog')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing runs off the side').toBeLessThanOrEqual(390);

    await page.getByTestId('draft-question-back').click();
    let asked = '';
    page.once('dialog', dialog => { asked = dialog.message(); void dialog.dismiss(); });
    await page.getByTestId('domain-editor-back').click();
    await expect.poll(() => asked).toContain('unsaved changes');
    await expect(page.getByTestId('draft-questions')).toContainText('Is it narrow?');
    page.once('dialog', dialog => void dialog.accept());
    await page.getByTestId('domain-editor-back').click();
    await expect(page).toHaveURL(/\/domains$/);
    await page.close();
  });

  test('someone who isn\'t an administrator is sent away', async ({ projectContext, request }) => {
    const key = `e2e-reader-646-${Date.now()}`;
    await load(request, key);
    const page = await projectContext.newPage();
    await page.goto(`/domains/${key}/edit`);
    await expect(page).toHaveURL(/\/$/);
    await page.close();
  });

  test('a question answered in writing is added, given a use, and published (#647)', async ({ adminContext, request }) => {
    const key = `e2e-edit-647-${Date.now()}`;
    await load(request, key);
    const page = await adminContext.newPage();
    await page.goto(`/domains/${key}/edit?tab=questions`);
    await page.getByTestId('draft-question-add').click();
    await page.getByTestId('draft-question-open-text').check();
    await page.getByTestId('draft-question-continue').click();
    await page.getByTestId('draft-question-text').fill('Who approves refunds?');
    await expect(page.getByTestId('draft-use-context')).toBeChecked();
    await page.getByTestId('draft-use-field').check();
    await expect(page.getByTestId('draft-fills-type')).toContainText('Stakeholder without an account');
    await saved(page, () => page.getByTestId('draft-question-save').click());
    await expect(page.getByTestId('draft-questions')).toContainText('Can fill a stakeholder name');

    await page.getByTestId('draft-review').click();
    await expect(page.getByTestId('draft-review-changes')).toContainText('the answer can fill a stakeholder’s name');
    await page.getByTestId('draft-publish').click();
    await expect(page.getByTestId('domain-published')).toHaveText('Version 2 is published.');
    await page.getByTestId('domain-tab-questions').click();
    await page.getByTestId('domain-questions').getByRole('button', { name: 'Who approves refunds?' }).click();
    await expect(page.getByText('The answer can name a stakeholder to add.')).toBeVisible();
    await page.close();
  });
});
