import { test, Browser, BrowserContext, Page, APIRequestContext } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { createBaseline, createImportFixture, createModelRelationship, createReport, createSolutionElement, deferSource,
  linkSource, loadDomain, recordSource } from '../fixtures/api-helper';

/**
 * #519: the UI review walk. Not an e2e test: it asserts nothing. It visits every route in four
 * views (light/dark x wide/narrow), runs axe on each, and writes to ui-review/:
 *   <page>--<state>--<view>.png   a full-page screenshot
 *   axe/<page>--<state>--<view>.json   axe's violations
 *   summary.md   every page's violations by impact, and the pages it couldn't reach
 *
 * Data: doc/samples/Requel.xml imported fresh (every entity type, so every detail route has a
 * target) with a model, two baselines, two sources and an import ready for review added to it, a new
 * empty project for the list pages' empty states, a loaded domain with a draft, and a detail id that
 * doesn't exist for the error state. Both projects are deleted at the end. The domain (ui-review-domain)
 * stays, since a loaded domain can't be deleted.
 *
 * Run with the app up on :8080 with the dev profile:  npm run ui-review
 * Narrow the run with UI_REVIEW_ONLY=<substring of a page name>, e.g. UI_REVIEW_ONLY=goal.
 * To compare two runs (#655), give both the same UI_REVIEW_PROJECT=<name>: the first makes the
 * projects under that name and leaves them, and the second finds them. UI_REVIEW_OUT=<folder> keeps
 * the runs apart.
 */

const BASE_URL = 'http://localhost:8080';
const OUT = path.resolve(__dirname, '..', '..', process.env['UI_REVIEW_OUT'] ?? 'ui-review');
const AUTH_DIR = path.resolve(__dirname, '..', '.auth');
const SAMPLE = path.resolve(__dirname, '..', '..', '..', 'doc', 'samples', 'Requel.xml');
const AXE = require.resolve('axe-core/axe.min.js');
const DOMAIN_FILE = path.resolve(__dirname, '..', 'fixtures', 'domain-514.xml');
const ONLY = process.env['UI_REVIEW_ONLY'];
const KEPT = process.env['UI_REVIEW_PROJECT'];

type Theme = 'light' | 'dark';
interface View { name: string; theme: Theme; width: number; height: number }
const VIEWS: View[] = [
  { name: 'light-wide', theme: 'light', width: 1440, height: 900 },
  { name: 'dark-wide', theme: 'dark', width: 1440, height: 900 },
  // Below the 768px point where the sidebar starts collapsed (layout.ts NARROW_QUERY).
  { name: 'light-narrow', theme: 'light', width: 390, height: 844 },
  { name: 'dark-narrow', theme: 'dark', width: 390, height: 844 },
];

/** What the walk resolved before visiting: project names and one id per detail route. */
interface Targets {
  project: string;
  empty: string;
  domain: string;
  ids: Record<string, string | undefined>;
}

type State = 'populated' | 'empty' | 'error';
interface Visit {
  page: string;
  state: State;
  /** null when the target data doesn't exist; the page is listed as not reached. */
  url: (t: Targets) => string | null;
  /** Visited signed out (the login page). */
  signedOut?: boolean;
}

const p = (t: Targets, rest = '') => `/projects/${encodeURIComponent(t.project)}${rest}`;
const e = (t: Targets, rest = '') => `/projects/${encodeURIComponent(t.empty)}${rest}`;
const detail = (key: string, segment: string, query = '') => (t: Targets) =>
  t.ids[key] ? p(t, `/${segment}/${encodeURIComponent(t.ids[key]!)}${query}`) : null;

/** The lists that have an empty state worth seeing, by route segment. */
const LISTS = ['stakeholders', 'goals', 'stories', 'actors', 'scenarios', 'use-cases', 'terms',
  'reports', 'assistants', 'open-issues', 'dictionary', 'references'];

/** The items with a form of their own for a new one, by route segment. */
const NEW_ITEMS = ['goals', 'stories', 'actors', 'scenarios', 'use-cases', 'stakeholders', 'terms', 'reports'];
const ORGANIZATION = 'UI Review';
/** As long as a name can be (255 characters), for a page whose title is one. */
const LONG_NAME = 'Zone by zone report on every requirement that the review board asked to see again '.repeat(4).slice(0, 255).trim();

const VISITS: Visit[] = [
  { page: 'login', state: 'populated', url: () => '/login', signedOut: true },
  { page: 'change-password', state: 'populated', url: () => '/change-password' },
  { page: 'dashboard', state: 'populated', url: () => '/' },
  { page: 'account', state: 'populated', url: () => '/account' },
  { page: 'settings', state: 'populated', url: () => '/settings' },
  { page: 'api-access', state: 'populated', url: () => '/account/api-access' },
  { page: 'users', state: 'populated', url: () => '/users' },
  { page: 'user-editor', state: 'populated', url: () => '/users/project' },
  { page: 'user-roles', state: 'populated', url: () => '/users/project?tab=roles' },
  { page: 'user-password', state: 'populated', url: () => '/users/project?tab=password' },
  { page: 'global-tags', state: 'populated', url: () => '/global-tags' },
  { page: 'tag-categories', state: 'populated', url: () => '/tag-categories' },
  { page: 'install-dictionary', state: 'populated', url: () => '/dictionary' },
  { page: 'organizations', state: 'populated', url: () => '/organizations' },
  { page: 'maintenance', state: 'populated', url: () => '/maintenance' },
  { page: 'projects', state: 'populated', url: () => '/projects' },
  { page: 'project-new', state: 'populated', url: () => '/projects/new' },
  { page: 'project-workspace', state: 'populated', url: t => p(t) },
  { page: 'project-editor', state: 'populated', url: t => p(t, '/edit') },
  { page: 'project-search', state: 'populated', url: t => p(t, '/search?q=project') },
  { page: 'steps', state: 'populated', url: t => p(t, '/steps') },
  { page: 'traceability', state: 'populated', url: t => p(t, '/traceability') },
  { page: 'traceability-gaps', state: 'populated', url: t => p(t, '/traceability?view=gaps') },
  { page: 'traceability-goals', state: 'populated', url: t => p(t, '/traceability?view=goals') },
  { page: 'model', state: 'populated', url: t => p(t, '/model') },
  { page: 'model-elements', state: 'populated', url: t => p(t, '/model?tab=elements') },
  { page: 'model-findings', state: 'populated', url: t => p(t, '/model?tab=findings') },
  { page: 'element-editor', state: 'populated', url: detail('element', 'model/elements') },
  { page: 'relationship-editor', state: 'populated', url: detail('relationship', 'model/relationships') },
  { page: 'baselines', state: 'populated', url: t => p(t, '/baselines') },
  { page: 'baseline-compare', state: 'populated',
    url: t => t.ids['from'] ? p(t, `/baselines/compare?from=${t.ids['from']}&to=${t.ids['to']}`) : null },
  { page: 'imports', state: 'populated', url: t => p(t, '/imports') },
  { page: 'import-review', state: 'populated', url: detail('import', 'imports') },
  { page: 'project-domains', state: 'populated', url: t => p(t, '/domains') },
  { page: 'project-domain', state: 'populated', url: t => p(t, `/domains/${t.domain}`) },
  { page: 'reference', state: 'populated', url: t => p(t, '/references/doc/ui-review-spec') },
  { page: 'reference-precedence', state: 'populated', url: t => p(t, '/references/doc/ui-review-spec?tab=precedence') },
  { page: 'domains', state: 'populated', url: () => '/domains' },
  { page: 'domain', state: 'populated', url: t => `/domains/${t.domain}` },
  { page: 'domain-editor', state: 'populated', url: t => `/domains/${t.domain}/edit` },
  { page: 'domain-editor-items', state: 'populated', url: t => `/domains/${t.domain}/edit?tab=items` },
  { page: 'domain-editor-questions', state: 'populated', url: t => `/domains/${t.domain}/edit?tab=questions` },
  { page: 'domain-question-editor', state: 'populated',
    url: t => t.ids['question'] ? `/domains/${t.domain}/edit/questions/${t.ids['question']}` : null },
  { page: 'domain-draft-preview', state: 'populated', url: t => `/domains/${t.domain}/edit/preview` },
  { page: 'domain-draft-publish', state: 'populated', url: t => `/domains/${t.domain}/edit/publish` },
  { page: 'organization-definitions', state: 'populated',
    url: () => `/organizations/${encodeURIComponent(ORGANIZATION)}/definitions` },
  { page: 'organization-definition', state: 'populated',
    url: t => t.ids['definition'] ? `/organizations/${encodeURIComponent(ORGANIZATION)}/definitions/${t.ids['definition']}` : null },
  ...NEW_ITEMS.map(segment => ({ page: `new-${segment}`, state: 'populated' as State,
    url: (t: Targets) => p(t, `/${segment}/new`) })),
  ...LISTS.map(list => ({ page: list, state: 'populated' as State, url: (t: Targets) => p(t, `/${list}`) })),
  { page: 'stakeholder-editor', state: 'populated', url: detail('stakeholder', 'stakeholders') },
  { page: 'stakeholder-access', state: 'populated', url: detail('stakeholder', 'stakeholders', '?tab=access') },
  { page: 'stakeholder-goals', state: 'populated', url: detail('stakeholder', 'stakeholders', '?tab=goals') },
  { page: 'goal-editor', state: 'populated', url: detail('goal', 'goals') },
  { page: 'goal-related', state: 'populated', url: detail('goal', 'goals', '?tab=related') },
  { page: 'goal-graph', state: 'populated', url: detail('goal', 'goals', '?tab=related&view=graph') },
  { page: 'goal-traceability', state: 'populated', url: detail('goal', 'goals', '?tab=traceability') },
  { page: 'story-editor', state: 'populated', url: detail('story', 'stories') },
  { page: 'story-traceability', state: 'populated', url: detail('story', 'stories', '?tab=traceability') },
  { page: 'story-notes', state: 'populated', url: detail('story', 'stories', '?tab=notes') },
  { page: 'story-actors', state: 'populated', url: detail('story', 'stories', '?tab=actors') },
  { page: 'actor-editor', state: 'populated', url: detail('actor', 'actors') },
  { page: 'actor-traceability', state: 'populated', url: detail('actor', 'actors', '?tab=traceability') },
  { page: 'scenario-editor', state: 'populated', url: detail('scenario', 'scenarios') },
  { page: 'step-editor', state: 'populated', url: detail('step', 'steps') },
  { page: 'use-case-editor', state: 'populated', url: detail('useCase', 'use-cases') },
  { page: 'use-case-diagram', state: 'populated', url: detail('useCase', 'use-cases', '?view=diagram') },
  { page: 'use-case-traceability', state: 'populated', url: detail('useCase', 'use-cases', '?tab=traceability') },
  { page: 'use-case-actors', state: 'populated', url: detail('useCase', 'use-cases', '?tab=actors') },
  { page: 'use-case-form', state: 'populated', url: detail('useCase', 'use-cases', '?edit=details') },
  { page: 'term-editor', state: 'populated', url: detail('term', 'terms') },
  { page: 'report-editor', state: 'populated', url: detail('report', 'reports') },
  { page: 'long-title', state: 'populated', url: detail('longReport', 'reports') },
  { page: 'definitions', state: 'populated', url: t => p(t, '/assistants?tab=definitions') },
  { page: 'data-handling', state: 'populated', url: t => p(t, '/assistants?tab=data-handling') },
  { page: 'definition-editor', state: 'populated', url: detail('definition', 'definitions') },
  { page: 'consistency-review', state: 'populated', url: t => p(t, '/consistency-review') },
  { page: 'consistency-results', state: 'populated', url: t => p(t, '/consistency-review?tab=results') },
  { page: 'project-workspace', state: 'empty', url: t => e(t) },
  ...LISTS.map(list => ({ page: list, state: 'empty' as State, url: (t: Targets) => e(t, `/${list}`) })),
  { page: 'goal-editor', state: 'error', url: t => p(t, '/goals/999999999') },
];

interface Result { visit: Visit; view: string; file: string; counts: Record<string, number>; rules: string[] }
const results: Result[] = [];
const unreached: string[] = [];
let targets: Targets;
let api: APIRequestContext;
let token: string;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ playwright }) => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'axe'), { recursive: true });
  api = await playwright.request.newContext({ baseURL: BASE_URL });
  const login = await api.post('/api/auth/login', {
    data: { username: process.env['E2E_ADMIN_USERNAME'] ?? 'admin',
      password: process.env['E2E_ADMIN_PASSWORD'] ?? 'admin' },
  });
  if (!login.ok()) throw new Error(`admin login failed: ${login.status()}`);
  token = (await login.json()).token;

  const stamp = Date.now();
  const name = KEPT ?? `ui-review-${stamp}`;
  const found = KEPT ? (await api.get(`/api/projects/${encodeURIComponent(name)}`, auth())).ok() : false;
  const project = found ? name
    : ((await command('ImportProject', { name }, fs.readFileSync(SAMPLE)))['entity'] as { name: string }).name;
  const empty = found ? `${name}-empty` : ((await command('EditProject', {
    projectName: null, name: `${name}-empty`, description: 'UI review: no entities', organizationName: ORGANIZATION,
  }))['entity'] as { name: string }).name;

  const first = async (segment: string, field = 'id') => {
    const rows = await list(project, segment);
    return rows.length ? String(rows[0][field]) : undefined;
  };
  const domain = 'ui-review-domain';
  if (!found) await addMore(project, domain, Number(await first('goals')), Number(await first('actors')));
  const baselines = await list(project, 'baselines');
  const draft = await draftOf(domain);
  targets = {
    project,
    empty,
    domain,
    ids: {
      stakeholder: await first('stakeholders'),
      goal: await first('goals'),
      story: await first('stories'),
      actor: await first('actors'),
      scenario: await first('scenarios'),
      step: await first('steps'),
      useCase: await first('use-cases'),
      term: await first('terms'),
      report: await first('reports'),
      longReport: (await list(project, 'reports')).find(row => row['name'] === LONG_NAME)?.['id'] as string | undefined,
      definition: await first('definitions', 'key'),
      element: await first('solution-elements'),
      relationship: await first('relationships'),
      import: await first('imports'),
      question: draft.content.questions[0]?.id,
      from: baselines.length > 1 ? String(baselines[baselines.length - 1]['id']) : undefined,
      to: baselines.length > 1 ? String(baselines[0]['id']) : undefined,
    },
  };
});

test.afterAll(async () => {
  writeSummary();
  if (!targets || KEPT) return;
  for (const name of [targets.project, targets.empty]) {
    await command('DeleteProject', { projectName: name }).catch(err =>
      console.warn(`[ui-review] couldn't delete ${name}: ${err}`));
  }
  await api.dispose();
});

for (const visit of VISITS) {
  const label = `${visit.page} (${visit.state})`;
  if (ONLY && !visit.page.includes(ONLY)) continue;
  test(label, async ({ browser }) => {
    const url = visit.url(targets);
    if (!url) {
      unreached.push(`${label}: the sample project has no target for it`);
      return;
    }
    for (const view of VIEWS) {
      const context = await newContext(browser, view, visit.signedOut);
      try {
        const page = await context.newPage();
        await page.goto(url);
        await settle(page);
        const file = `${visit.page}--${visit.state}--${view.name}`;
        await growToContent(page, view);
        await page.screenshot({ path: path.join(OUT, `${file}.png`), fullPage: true });
        const violations = await runAxe(page);
        fs.writeFileSync(path.join(OUT, 'axe', `${file}.json`), JSON.stringify(violations, null, 2));
        const counts: Record<string, number> = {};
        for (const v of violations) counts[v.impact ?? 'unknown'] = (counts[v.impact ?? 'unknown'] ?? 0) + v.nodes.length;
        results.push({ visit, view: view.name, file, counts,
          rules: violations.map(v => `${v.impact}: ${v.id} (${v.nodes.length})`) });
      } finally {
        await context.close();
      }
    }
  });
}

// ---------------------------------------------------------------------------

function auth() {
  return { headers: { Authorization: `Bearer ${token}` } };
}

async function command(type: string, input: Record<string, unknown>, file?: Buffer)
    : Promise<Record<string, unknown>> {
  const res = file
    ? await api.post(`/api/commands/${type}`, {
      ...auth(),
      multipart: {
        input: { name: 'input', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(input)) },
        file: { name: 'Requel.xml', mimeType: 'application/xml', buffer: file },
      },
    })
    : await api.post(`/api/commands/${type}`, { ...auth(), data: input });
  if (!res.ok()) throw new Error(`${type} failed: ${res.status()} ${await res.text()}`);
  return res.json();
}

/** A project's items of a kind, or none when it has no such read. */
async function list(project: string, segment: string): Promise<Record<string, unknown>[]> {
  const res = await api.get(`/api/projects/${encodeURIComponent(project)}/${segment}`, auth());
  return res.ok() ? res.json() as Promise<Record<string, unknown>[]> : [];
}

interface Draft { revision: string | null; baseVersion: number; content: { questions: { id: string }[] } }

/** A domain's draft, or its published version when it has none yet. */
async function draftOf(domain: string): Promise<Draft> {
  return (await api.get(`/api/domains/${domain}/draft`, auth())).json() as Promise<Draft>;
}

/** What the sample project doesn't have: a model, baselines, sources, an import, and a domain's draft. */
async function addMore(project: string, domain: string, goalId: number, actorId: number): Promise<void> {
  await createBaseline(api, project, 'First review');
  const system = await createSolutionElement(api, project, 'Review portal', 'SYSTEM');
  const app = await createSolutionElement(api, project, 'Web app', 'CONTAINER', system.id);
  const database = await createSolutionElement(api, project, 'Database', 'CONTAINER', system.id);
  await createModelRelationship(api, project, { type: 'Actor', id: actorId }, { type: 'SolutionElement', id: app.id },
    'Elicits requirements', 'HTTPS');
  await createModelRelationship(api, project, { type: 'SolutionElement', id: app.id },
    { type: 'SolutionElement', id: database.id }, 'Reads and writes', 'JDBC');
  await createBaseline(api, project, 'With a model');
  await recordSource(api, project, { system: 'doc', externalId: 'ui-review-spec', title: 'Product specification',
    kind: 'DOCUMENT', locatorType: 'URL', locator: 'https://example.com/spec' });
  await recordSource(api, project, { system: 'doc', externalId: 'ui-review-policy', title: 'Policy', kind: 'DOCUMENT' });
  await linkSource(api, project, { entityType: 'Goal', entityId: goalId, system: 'doc', externalId: 'ui-review-spec',
    fragment: '§ 2.1 Scope' });
  await deferSource(api, project, ['doc', 'ui-review-spec'], ['doc', 'ui-review-policy'], 'The policy governs access.');
  await createImportFixture(api, project);
  await createReport(api, project, LONG_NAME);

  const xml = fs.readFileSync(DOMAIN_FILE, 'utf-8').replace(/(<domain [^>]*key=)"[^"]*"/, `$1"${domain}"`)
    .replace(/<name>[^<]*<\/name>/, '<name>UI review</name>');
  await loadDomain(api, xml);
  // The domain outlives the projects, so an earlier run may have left its draft, which does as well.
  const draft = await draftOf(domain);
  if (draft.revision === null) {
    await command('SaveDomainDraft', { domainKey: domain, revision: null, baseVersion: draft.baseVersion,
      content: { ...draft.content, description: 'Edited for the UI review' } });
  }
}

async function newContext(browser: Browser, view: View, signedOut?: boolean): Promise<BrowserContext> {
  const context = await browser.newContext({
    baseURL: BASE_URL,
    viewport: { width: view.width, height: view.height },
    colorScheme: view.theme,
    // A transition caught halfway would show up as a difference between two runs.
    reducedMotion: 'reduce',
    storageState: signedOut ? undefined : path.join(AUTH_DIR, 'admin.json'),
  });
  // The theme service reads its mode from localStorage before Angular starts.
  await context.addInitScript(theme => {
    try { localStorage.setItem('requel_theme', theme); } catch { /* storage blocked */ }
  }, view.theme);
  return context;
}

/** Waits for the page's data: no loading indicator left, then a beat for late renders. */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('domcontentloaded');
  // The event stream keeps a request open, so 'networkidle' never comes.
  await page.locator('app-loading-state').first()
    .waitFor({ state: 'detached', timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(1000);
}

/**
 * The layout scrolls inside its own content area, so a full-page screenshot stops at the window.
 * Grow the window by whatever the tallest scrolled area hides (capped), then let it re-lay out.
 */
async function growToContent(page: Page, view: View): Promise<void> {
  const hidden = await page.evaluate(() => {
    let most = 0;
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const overflowY = getComputedStyle(el).overflowY;
      if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) {
        most = Math.max(most, el.scrollHeight - el.clientHeight);
      }
    }
    return most;
  });
  if (hidden > 0) {
    await page.setViewportSize({ width: view.width, height: Math.min(view.height + hidden, 8000) });
    await page.waitForTimeout(300);
  }
}

interface AxeViolation { id: string; impact: string | null; help: string; nodes: { target: string[] }[] }

async function runAxe(page: Page): Promise<AxeViolation[]> {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (ctx: Document, opts: object) => Promise<{ violations: AxeViolation[] }> } }).axe;
    const result = await axe.run(document, { resultTypes: ['violations'] });
    return result.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help,
      nodes: v.nodes.map(n => ({ target: n.target })) }));
  });
}

function writeSummary(): void {
  const impacts = ['critical', 'serious', 'moderate', 'minor'];
  const lines = [
    '# UI review walk',
    '',
    `Run ${new Date().toISOString()} against ${BASE_URL}. Node counts per impact; rules in the last column.`,
    '',
    `| Page | State | View | ${impacts.join(' | ')} | Rules |`,
    `|---|---|---|${impacts.map(() => '---').join('|')}|---|`,
    ...results.map(r => `| ${r.visit.page} | ${r.visit.state} | ${r.view} | `
      + impacts.map(i => r.counts[i] ?? 0).join(' | ') + ` | ${r.rules.join('; ')} |`),
    '',
    '## Not reached',
    '',
    ...(unreached.length ? unreached.map(u => `- ${u}`) : ['None.']),
    '',
  ];
  fs.writeFileSync(path.join(OUT, 'summary.md'), lines.join('\n'));
}
