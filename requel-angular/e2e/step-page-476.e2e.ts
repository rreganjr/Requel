import { test, expect } from './fixtures/auth';
import {
  createProject, deleteProject, createScenario, setScenarioSteps, addIssue, addPosition,
  itemKey,
} from './fixtures/api-helper';
import { ScenarioEditorPage } from './pages/ScenarioEditorPage';

// #476: a step's own page, where its issues can be seen and resolved. A row whose step has open issues
// has a warning triangle that opens them, and Open Issues links them too. Since #628 they are on the
// page's Notes & issues tab.
// The issues are added through the API so the test doesn't depend on analysis timing.

const PROJECT_NAME = `e2e-step-page-${Date.now()}`;
const enc = encodeURIComponent(PROJECT_NAME);

test.beforeAll(async ({ request }) => {
  await createProject(request, PROJECT_NAME, 'Step page #476 e2e project');
});

test.afterAll(async ({ request }) => {
  await deleteProject(request, PROJECT_NAME);
});

test.describe('Step page (#476)', () => {

  test('the triangle on the row opens the step page; resolve and rename there', async ({ adminContext, request }) => {
    const ts = Date.now();
    const scenario = await createScenario(request, PROJECT_NAME, `e2e-step-page-scenario-${ts}`);
    const [stepId] = await setScenarioSteps(request, scenario,
      [`Member fills in the form ${ts}`, `The system records the request ${ts}`]);
    const issueText = `Step issue ${ts}`;
    const issue = await addIssue(request, PROJECT_NAME, 'Step', stepId, issueText, false, 'HIGH');
    await addPosition(request, PROJECT_NAME, issue.id, 'Leave it as it is');

    const page = await adminContext.newPage();
    await Promise.all([
      page.waitForResponse(r => /\/scenarios\/\d+$/.test(r.url()) && r.status() === 200),
      page.goto(`/projects/${enc}/scenarios/${scenario.id}`),
    ]);

    const rows = page.getByTestId('scenario-step-row');
    const icon = rows.nth(0).getByTestId('scenario-step-issues');
    await expect(icon).toBeVisible();
    await expect(icon).toHaveAttribute('data-severity', 'HIGH');
    await expect(icon).toHaveAttribute('aria-label', /Step 1: \d+ open issues?, highest HIGH/i);

    await icon.click();
    await page.waitForURL(new RegExp(`/projects/${enc}/steps/${await itemKey(request, PROJECT_NAME, 'steps', stepId)}\\?.*tab=notes`));

    const issueItem = page.getByTestId('annotation-issue').filter({ hasText: issueText });
    const positionItem = issueItem.getByTestId('annotation-position').filter({ hasText: 'Leave it as it is' });
    await expect(positionItem).toBeVisible();
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/ResolveIssue')),
      positionItem.getByTestId('annotation-resolve-issue').click(),
    ]);
    await expect(page.locator('[data-testid="annotation-issue"][data-resolved="true"]', { hasText: issueText }))
      .toBeVisible();

    await page.getByTestId('step-editor-tab-step').click();
    await expect(page.getByTestId('step-name')).toHaveValue(`Member fills in the form ${ts}`);
    await expect(page.getByTestId('step-used-in-row')).toHaveCount(1);
    await page.getByTestId('step-name').fill(`Member completes the form ${ts}`);
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/commands/EditScenarioStep') && r.status() === 200),
      page.getByTestId('step-save').click(),
    ]);

    await Promise.all([
      page.waitForResponse(r => /\/scenarios\/SC-\w{6}$/.test(r.url()) && r.status() === 200),
      page.getByTestId('step-used-in-link').first().click(),
    ]);
    await expect(rows.nth(0).getByTestId('scenario-step-name')).toHaveText(`Member completes the form ${ts}`);
    // The HIGH issue is resolved; anything left on the step comes from analysis, never HIGH.
    await expect(rows.nth(0).locator('[data-testid="scenario-step-issues"][data-severity="HIGH"]'))
      .toHaveCount(0);

    await page.close();
  });

  test('leaving a scenario with unsaved changes for a step\'s page asks first', async ({ adminContext, request }) => {
    const ts = Date.now();
    const scenario = await createScenario(request, PROJECT_NAME, `e2e-step-page-dirty-${ts}`);
    await setScenarioSteps(request, scenario, [`Member signs in ${ts}`, `Member signs out ${ts}`]);

    const page = await adminContext.newPage();
    const editor = new ScenarioEditorPage(page);
    await page.goto(`/projects/${enc}/scenarios/${scenario.id}`);
    await editor.stepAction(editor.stepRows().nth(0), 'Move down');

    page.once('dialog', dialog => dialog.dismiss());
    await editor.stepAction(editor.stepRows().nth(0), 'Open step page');
    await editor.expectSteps([`Member signs out ${ts}`, `Member signs in ${ts}`]);
    page.once('dialog', dialog => dialog.accept());
    await editor.stepAction(editor.stepRows().nth(0), 'Open step page');
    await expect(page.getByTestId('step-name')).toHaveValue(`Member signs out ${ts}`);

    await page.close();
  });

  test('Open Issues links a step issue to the step page', async ({ adminContext, request }) => {
    const ts = Date.now();
    const scenario = await createScenario(request, PROJECT_NAME, `e2e-step-page-open-${ts}`);
    const [stepId] = await setScenarioSteps(request, scenario, [`Member pays the fine ${ts}`]);
    const issueText = `Open step issue ${ts}`;
    await addIssue(request, PROJECT_NAME, 'Step', stepId, issueText, true);

    const page = await adminContext.newPage();
    await Promise.all([
      page.waitForResponse(r => r.url().includes(`/api/projects/${enc}/open-issues`) && r.status() === 200),
      page.goto(`/projects/${enc}/open-issues`),
    ]);
    const row = page.getByRole('row', { name: new RegExp(issueText) });
    await row.getByTestId('open-issue-entity-link').click();
    await page.waitForURL(new RegExp(`/projects/${enc}/steps/${await itemKey(request, PROJECT_NAME, 'steps', stepId)}\\?tab=notes$`));
    await expect(page.getByTestId('annotation-issue').filter({ hasText: issueText })).toBeVisible();

    await page.close();
  });
});
