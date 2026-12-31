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
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/auth';
import { ProjectsPage } from './pages/ProjectsPage';
import { addDomain, createProject, deleteProject, loadDomain } from './fixtures/api-helper';

// #515 (from #565's coverage review): a domain question is an issue on the project with a Choose
// position per answer. Choosing one adds that answer's requirements and raises its follow-on.
// #647: one answered in writing is answered on Open Issues, and its answer can add a stakeholder.

const KEY = 'e2e-domain-514';
const QUESTION = 'Is this self-hosted, or built on a site builder?';
const WRITTEN_KEY = 'e2e-domain-647';
const REFUNDS = 'Who approves refunds?';
const DIFFERENT = 'What makes this shop different?';

test.beforeAll(async ({ request }) => {
  for (const file of ['domain-514.xml', 'domain-647.xml']) {
    const result = await loadDomain(request, readFileSync(path.resolve(process.cwd(), 'e2e', 'fixtures', file), 'utf-8'));
    expect(['LOADED', 'UNCHANGED']).toContain((result['entity'] as { outcome: string }).outcome);
  }
});

const openRow = (page: Page, question: string) => page.getByTestId('open-issue-toggle').and(page.getByRole('button', { name: `Open issue: ${question}` }));

test.describe('Answering a domain question (#515)', () => {

  test('choosing an answer adds its requirements and raises its follow-on', async ({ adminContext, request }) => {
    const name = `E2E Domain Answer 515 ${Date.now()}`;
    await createProject(request, name, 'A project that answers a domain question.');
    const page = await adminContext.newPage();
    try {
      await addDomain(request, name, KEY);
      await page.goto(`/projects/${encodeURIComponent(name)}`);
      await expect(page.getByTestId('count-goals')).toContainText('1');

      await new ProjectsPage(page).openTool('annotations');
      const issue = page.getByTestId('workspace-project-annotations')
        .getByTestId('annotation-issue').filter({ hasText: QUESTION });
      const answer = issue.getByTestId('annotation-position').filter({ hasText: 'Self-hosted' });
      await expect(answer.getByTestId('annotation-resolve-issue')).toContainText('Choose');
      const [resolved] = await Promise.all([
        page.waitForResponse(r => r.url().includes('/api/commands/ResolveIssue')),
        answer.getByTestId('annotation-resolve-issue').click(),
      ]);
      expect(resolved.ok()).toBe(true);

      await page.reload();
      await expect(page.getByTestId('count-goals')).toContainText('2');
      await new ProjectsPage(page).openTool('annotations');
      const annotations = page.getByTestId('workspace-project-annotations');
      await expect(annotations.locator('[data-testid="annotation-issue"][data-resolved="true"]',
        { hasText: QUESTION })).toBeVisible();
      await expect(annotations.getByTestId('annotation-issue').filter({ hasText: 'Who patches the server?' }))
        .toBeVisible();
    } finally {
      await page.close();
      await deleteProject(request, name).catch(() => undefined);
    }
  });

  test('an answer in writing adds the stakeholder it names, once that has been looked at (#647)', async ({ adminContext, request }) => {
    const name = `E2E Domain Answer 647 ${Date.now()}`;
    await createProject(request, name, 'A project that answers in writing.');
    const page = await adminContext.newPage();
    try {
      await addDomain(request, name, WRITTEN_KEY);
      await page.goto(`/projects/${encodeURIComponent(name)}`);
      await new ProjectsPage(page).openTool('annotations');
      const issue = page.getByTestId('workspace-project-annotations').getByTestId('annotation-issue').filter({ hasText: REFUNDS });
      await expect(issue.getByTestId('annotation-resolve-issue')).toHaveText(['Ignore']);
      await issue.getByTestId('annotation-answer').click();

      await expect(page).toHaveURL(/open-issues\?issue=\d+$/);
      await page.getByTestId('issue-answer-text').fill('Customer Operations');
      await expect(page.getByTestId('issue-answer-new')).toHaveText('Customer Operations');
      await page.getByTestId('issue-answer-save').click();
      await expect(page.getByTestId('open-issues-notice')).toHaveText('Answer saved, and the stakeholder “Customer Operations” added.');
      await expect(page.getByTestId('open-issue-text')).toHaveText([DIFFERENT]);

      await openRow(page, DIFFERENT).click();
      await expect(page.getByTestId('issue-answer-review')).toHaveCount(0);
      await page.getByTestId('issue-answer-text').fill('Every product is made to order.\nNothing is kept in stock.');
      await page.getByTestId('issue-answer-save').click();
      await expect(page.getByTestId('open-issues-notice')).toHaveText('Answer saved.');
      await expect(page.getByTestId('open-issues-empty')).toBeVisible();

      await page.goto(`/projects/${encodeURIComponent(name)}`);
      await new ProjectsPage(page).openTool('annotations');
      const answered = page.locator('[data-testid="annotation-issue"][data-resolved="true"]');
      await expect(answered.filter({ hasText: DIFFERENT })).toContainText('Every product is made to order.');
      await answered.filter({ hasText: REFUNDS }).getByTestId('annotation-answered-item').getByRole('link').click();
      await expect(page).toHaveURL(/\/stakeholders\/SH-/);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Customer Operations');
    } finally {
      await page.close();
      await deleteProject(request, name).catch(() => undefined);
    }
  });
});
