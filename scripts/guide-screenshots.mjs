#!/usr/bin/env node
//
// guide-screenshots.mjs — retake the user guide's screenshots (#377).
//
// Drives a running Requel with Playwright and writes website/images/guide/*.png, so every
// release's guide shows the same data. It changes the data it runs against, so point it at a
// throwaway install, never a real one:
//
//   1. Start Requel on a new, empty database (see doc/guides/INSTALL.md), with AI on and pointed at
//      this script's stand-in for a model (guide-ai.mjs), and wait for the first start to finish:
//        REQUEL_AI_ENABLED=true REQUEL_AI_PROVIDER=openai-compat REQUEL_AI_MODEL=guide
//        REQUEL_AI_API_KEY=guide REQUEL_AI_BASE_URL=http://localhost:11500
//      In Docker, the base URL is http://host.docker.internal:11500.
//   2. From the repo root (requel-angular's node_modules must be installed):
//        node scripts/guide-screenshots.mjs
//
// Before the screenshots it sets the install up, skipping what is already done:
//   - imports doc/samples/Requel.xml (Projects -> Import);
//   - gives the user "Manage API tokens", so My account has API access, and makes a token;
//   - takes two baselines, accepts two words, and imports a document, ready to review.
//
// Settings (environment variables):
//   REQUEL_URL       default http://localhost:8080
//   REQUEL_USER      default admin (needs System administrator)
//   REQUEL_PASSWORD  default admin
//   REQUEL_PROJECT   default Requel (the sample's name)
//   GUIDE_OUT        default website/images/guide
//   GUIDE_AI_PORT    default 11500, where the stand-in listens
//   CHROMIUM_PATH    a Chromium binary, if Playwright's own browsers aren't installed
//
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCUMENT, startGuideAi } from './guide-ai.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'requel-angular', 'package.json'));
const { chromium } = require('@playwright/test');

const BASE = process.env.REQUEL_URL ?? 'http://localhost:8080';
const USER = process.env.REQUEL_USER ?? 'admin';
const PASSWORD = process.env.REQUEL_PASSWORD ?? 'admin';
const PROJECT = process.env.REQUEL_PROJECT ?? 'Requel';
const OUT = path.resolve(root, process.env.GUIDE_OUT ?? 'website/images/guide');
const P = encodeURIComponent(PROJECT);
const AI_PORT = Number(process.env.GUIDE_AI_PORT ?? 11500);

async function api(token, url) {
  const res = await fetch(`${BASE}/api${url}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`GET ${url}: ${res.status}`);
  return res.json();
}

async function run(token, command, input) {
  const res = await fetch(`${BASE}/api/commands/${command}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectName: PROJECT, ...input }),
  });
  if (!res.ok) throw new Error(`${command}: ${res.status} ${await res.text()}`);
  return res.json();
}

async function projectExists(token) {
  const res = await fetch(`${BASE}/api/projects/${P}`, { headers: { Authorization: `Bearer ${token}` } });
  return res.ok;
}

async function idOf(token, kind, name) {
  const list = await api(token, `/projects/${P}/${kind}`);
  const items = Array.isArray(list) ? list : (list.content ?? []);
  const hit = items.find(i => (i.name ?? '').startsWith(name));
  if (!hit) throw new Error(`no ${kind} named "${name}" in ${PROJECT}`);
  return hit.id;
}

const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: USER, password: PASSWORD }),
});
if (!login.ok) throw new Error(`login as ${USER} failed: ${login.status}`);
const { token } = await login.json();

const ai = await startGuideAi(AI_PORT);

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

// Not 'networkidle': the live-refresh event stream keeps a request open for good.
async function open(route) {
  await page.goto(`${BASE}${route}`, { waitUntil: 'load' });
  try {
    await page.locator('main').first().waitFor();
  } catch (e) {
    // Say where the page went (a redirect to sign-in, an error page) and keep a picture of it.
    const shot = path.join(root, 'tmp', 'guide-failure.png');
    mkdirSync(path.dirname(shot), { recursive: true });
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
    throw new Error(`${route} didn't load: the page is ${page.url()} (screenshot ${shot})`, { cause: e });
  }
  await page.waitForTimeout(2000);  // let data, lazy panels and skeletons settle
}

// The UI reads the user's permissions at login, so setup logs in again after changing them.
async function logIn({ shoot = false } = {}) {
  await page.goto(`${BASE}/login`);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(`${BASE}/login`);
  if (shoot) {
    await page.waitForTimeout(1000);  // let the button's color settle
    await page.screenshot({ path: path.join(OUT, 'login.png') });
  }
  await page.locator('#username').fill(USER);
  await page.locator('#password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(u => !u.pathname.endsWith('/login'));
  if (page.url().endsWith('/change-password')) {
    // #381: a fresh install's admin must choose a new password before anything else opens.
    throw new Error(`${USER} must change the default password first: sign in at ${BASE}/ in a browser,`
      + ' set a new one, then run this again with REQUEL_PASSWORD set to it');
  }
}

await logIn({ shoot: true });

// Setup 1: the sample project, as a user who imports it sees it (its saved analysis, not re-run).
if (!(await projectExists(token))) {
  console.log(`importing doc/samples/Requel.xml as ${PROJECT}`);
  await open('/projects');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator('main').getByRole('button', { name: 'Import' }).click(),
  ]);
  await chooser.setFiles(path.join(root, 'doc/samples/Requel.xml'));
  await page.getByText('Project imported successfully.').waitFor({ timeout: 120_000 });
  if (!(await projectExists(token))) throw new Error(`the import didn't create ${PROJECT}`);
}

// Setup 2: manageApiTokens, so My account has API access.
await open(`/users/${encodeURIComponent(USER)}?tab=roles`);
const tokens = page.locator('#permission-ProjectUserRole-manageApiTokens');
if (!(await tokens.isChecked())) {
  console.log(`granting ${USER} manageApiTokens`);
  await tokens.check();
  await page.getByTestId('user-save').click();
  await page.waitForTimeout(2000);
  await logIn();
}
await open('/account/api-access');
if (await page.getByText('No tokens yet').isVisible()) {
  await page.getByRole('button', { name: 'New token' }).click();
  await page.getByRole('dialog').getByRole('textbox').first().fill('claude-desktop');
  await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
}

// Setup 3: something on the pages that start empty.
if ((await api(token, `/projects/${P}/baselines`)).length === 0) {
  console.log('taking baselines and accepting words');
  for (const name of ['First review', 'Sent to the client']) await run(token, 'CreateBaseline', { name });
  for (const lemma of ['requel', 'stakeholder']) await run(token, 'AddProjectDictionaryWord', { lemma });
}

// Setup 4: an import that is ready to review.
const imports = async () => (await api(token, `/projects/${P}/imports`));
if ((await imports()).length === 0) {
  console.log(`importing "${DOCUMENT.title}"`);
  await run(token, 'StartDocumentImport', { sourceTitle: DOCUMENT.title, text: DOCUMENT.text })
    .catch(e => { throw new Error(`the document wasn't imported. Is AI set up as this script's header says? ${e.message}`); });
}
let review;
for (let tries = 0; tries < 60; tries++) {
  review = (await imports())[0];
  if (review.status !== 'EXTRACTING') break;
  await page.waitForTimeout(1000);
}
if (review.status !== 'READY') throw new Error(`the import is ${review.status}: ${review.errorSummary ?? ''}`);

// Each shot: file name, route, and options. full: capture the whole page, not just the first
// screen. element (and hasText): capture only the first element that matches. before: something
// to do on the page first (never saved).
const perm = (type, op) => `stakeholder-perm-com.rreganjr.requel.project.${type}[${op}]`;
const shots = [
  { name: 'projects', route: '/projects' },
  { name: 'project-new', route: '/projects/new' },
  { name: 'project-overview', route: `/projects/${P}`, full: true },
  { name: 'traceability', route: `/projects/${P}/traceability` },
  { name: 'baselines', route: `/projects/${P}/baselines` },
  { name: 'goals', route: `/projects/${P}/goals` },
  { name: 'goal-editor', route: `/projects/${P}/goals/${await idOf(token, 'goals', 'Collaborative Elicitation')}`, full: true },
  { name: 'story-editor', route: `/projects/${P}/stories/${await idOf(token, 'stories', 'Poor Communication')}`, full: true },
  { name: 'use-case-editor', route: `/projects/${P}/use-cases/${await idOf(token, 'use-cases', 'A user creates a new project')}`, full: true },
  { name: 'scenario-editor', route: `/projects/${P}/scenarios/${await idOf(token, 'scenarios', 'Create a new project')}`, full: true },
  { name: 'terms', route: `/projects/${P}/terms` },
  {
    name: 'model',
    route: `/projects/${P}/model`,
    before: async page => {
      await page.locator('app-model-tree').getByText(PROJECT, { exact: true }).click();
    },
  },
  { name: 'stakeholders', route: `/projects/${P}/stakeholders` },
  {
    name: 'stakeholder-permissions',
    route: `/projects/${P}/stakeholders/${await idOf(token, 'stakeholders', 'Builtin Project User')}?tab=access`,
    full: true,
    // Tick Use case Edit and Delete (not saved) to show what comes with them.
    before: async page => {
      await page.getByTestId(perm('UseCase', 'Edit')).click();
      await page.getByTestId(perm('UseCase', 'Delete')).click();
    },
  },
  {
    // One issue with its positions: what resolving looks like.
    name: 'issue',
    route: `/projects/${P}/goals/${await idOf(token, 'goals', 'Automatted Assistance')}?tab=notes`,
    element: '[data-testid="annotation-issue"]',
    hasText: 'The word "Automatted"',
  },
  {
    name: 'open-issues',
    route: `/projects/${P}/open-issues`,
    before: async page => {
      await page.getByRole('button', { name: /^Open issue/ }).nth(1).click();
      await page.waitForTimeout(1000);
    },
  },
  { name: 'project-checks', route: `/projects/${P}/assistants` },
  { name: 'dictionary', route: `/projects/${P}/dictionary` },
  { name: 'consistency-review', route: `/projects/${P}/consistency-review` },
  { name: 'import-review', route: `/projects/${P}/imports/${review.id}` },
  { name: 'definitions', route: `/projects/${P}/assistants?tab=definitions` },
  { name: 'definition-editor', route: `/projects/${P}/definitions/ai-review-goal`, full: true },
  { name: 'reports', route: `/projects/${P}/reports` },
  { name: 'user-editor', route: `/users/${encodeURIComponent(USER)}?tab=roles` },
  { name: 'account', route: '/account' },
  { name: 'api-access', route: '/account/api-access' },
];

const SCREEN = page.viewportSize();
for (const { name, route, full, element, hasText, before } of shots) {
  await open(route);
  if (before) {
    await before(page);
    await page.waitForTimeout(500);
  }
  // Without the highlight of whatever was used last.
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.activeElement?.blur());
  const file = path.join(OUT, `${name}.png`);
  if (element) {
    await page.locator(element, hasText ? { hasText } : {}).first().screenshot({ path: file });
  } else {
    if (full) {
      // The page scrolls inside the window, so make the window as tall as the page.
      const height = await page.evaluate(() => {
        const main = document.querySelector('#main-content');
        return Math.ceil(main.getBoundingClientRect().top + main.scrollHeight);
      });
      await page.setViewportSize({ ...SCREEN, height: Math.max(SCREEN.height, height) });
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: file });
    await page.setViewportSize(SCREEN);
  }
  console.log(`${name}.png  ${route}`);
}

await browser.close();
ai.close();
console.log(`wrote ${shots.length + 1} screenshots to ${path.relative(root, OUT)}`);
