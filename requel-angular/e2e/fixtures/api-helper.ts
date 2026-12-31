/**
 * API helpers for test setup/teardown.
 * These call the backend REST API directly (no UI) so tests can create
 * and destroy fixtures without going through the browser.
 */
import { APIRequestContext } from '@playwright/test';

const BASE_URL = 'http://localhost:8080';

export interface ProjectFixture {
  id: number;
  version: number;
  name: string;
}

export interface GoalFixture {
  id: number;
  version: number;
  name: string;
  projectName: string;
}

export interface StoryFixture {
  id: number;
  version: number;
  name: string;
  projectName: string;
}

export interface ActorFixture {
  id: number;
  version: number;
  name: string;
  projectName: string;
}

export interface UseCaseFixture {
  id: number;
  version: number;
  name: string;
  projectName: string;
}

export interface ScenarioFixture {
  id: number;
  version: number;
  name: string;
  projectName: string;
}

export interface UserFixture {
  id: number;
  version: number;
  username: string;
}

export interface ReportFixture {
  id: number;
  version: number;
  name: string;
  projectName: string;
}

export interface TermFixture {
  id: number;
  version: number;
  name: string;
  projectName: string;
}

export interface PreferencesFixture {
  sidebarProjectLimit: number;
  sidebarProjectStaleness: string;
}

export interface IssueFixture {
  id: number;
  projectName: string;
}

export interface PositionFixture {
  id: number;
  issueId: number;
  projectName: string;
}

export interface NoteFixture {
  id: number;
  projectName: string;
}

export interface ArgumentFixture {
  id: number;
  positionId: number;
  projectName: string;
}

async function getAdminToken(api: APIRequestContext): Promise<string> {
  const username = process.env['E2E_ADMIN_USERNAME'] ?? 'admin';
  const password = process.env['E2E_ADMIN_PASSWORD'] ?? 'admin';
  const res = await api.post(`${BASE_URL}/api/auth/login`, {
    data: { username, password },
  });
  if (!res.ok()) {
    throw new Error(`API helper login failed: ${res.status()} — set E2E_ADMIN_PASSWORD if the default was changed`);
  }
  const { token } = await res.json();
  return token as string;
}

async function command(
  api: APIRequestContext,
  token: string,
  type: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const res = await api.post(`${BASE_URL}/api/commands/${type}`, {
    data: body,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok()) {
    throw new Error(`Command ${type} failed: ${res.status()} ${await res.text()}`);
  }
  return res.json() as Promise<Record<string, unknown>>;
}

/**
 * #514: load a domain file as admin (LoadDomain). Loading the same key and version again changes
 * nothing, so a rerun against the same database is harmless.
 */
export async function loadDomain(api: APIRequestContext, xml: string): Promise<Record<string, unknown>> {
  const token = await getAdminToken(api);
  return command(api, token, 'LoadDomain', { content: xml });
}

/** #515: add a loaded domain to a project as admin (AddDomain): its base set and first question. */
export async function addDomain(api: APIRequestContext, projectName: string, domainKey: string): Promise<Record<string, unknown>> {
  const token = await getAdminToken(api);
  return command(api, token, 'AddDomain', { projectName, domainKey });
}

/** #640: record a source of a project as admin (RecordSource), as an import or an AI client does. */
export async function recordSource(api: APIRequestContext, projectName: string, source: { system: string; externalId: string;
    title?: string; kind?: string; note?: string; locatorType?: 'URL' | 'PATH'; locator?: string; contentHash?: string }): Promise<void> {
  await command(api, await getAdminToken(api), 'RecordSource', { projectName, ...source });
}

/** #640: link an item to a fragment of a recorded source as admin (LinkSource). */
export async function linkSource(api: APIRequestContext, projectName: string, link: { entityType: string; entityId: number; system: string;
    externalId: string; fragment?: string; fragmentText?: string; relation?: 'DERIVED_FROM' | 'CITES' }): Promise<void> {
  await command(api, await getAdminToken(api), 'LinkSource', { projectName, ...link });
}

/** #640: record as admin that one source defers to another (AddSourceAuthority). Each is [system, external id]. */
export async function deferSource(api: APIRequestContext, projectName: string, source: readonly [string, string],
                                  to: readonly [string, string], note?: string): Promise<void> {
  await command(api, await getAdminToken(api), 'AddSourceAuthority', { projectName, system: source[0], externalId: source[1],
    defersToSystem: to[0], defersToExternalId: to[1], note });
}

export async function createProject(
  api: APIRequestContext,
  name: string,
  description = '',
  organizationName = 'E2E Test Org',
): Promise<ProjectFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditProject', {
    projectName: null,
    name,
    description: description || null,
    organizationName,
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { id: entity.id, version: entity.version, name: entity.name };
}

/**
 * Delete a project by name via the backend DeleteProject command (#240). Cleans up
 * e2e-* fixture projects and drives the delete path directly. Omits the optimistic
 * `version` (the backend skips the lock check when it is absent) so callers need not
 * track it. Admin-authenticated, like the other helpers here.
 */
export async function deleteProject(
  api: APIRequestContext,
  projectName: string
): Promise<void> {
  // Best-effort teardown: a failed cleanup delete must never fail an otherwise
  // passing test (the specs' own afterEach cleanups already swallow errors the
  // same way). DeleteProject has cascade/session bugs for richer entity graphs
  // (orphan scenarios, and a detached-IssueImpl session-contamination 500 when a
  // use-case with actors/annotations is deleted) tracked in the #240 cascade
  // hardening ticket; a leaked e2e-* project is harmless.
  const token = await getAdminToken(api);
  try {
    await command(api, token, 'DeleteProject', { projectName });
  } catch (err) {
    console.warn(`[e2e cleanup] deleteProject(${projectName}) failed; leaving project behind: ${err}`);
  }
}

/**
 * List all project names visible to the admin user via GET /api/projects.
 * Useful for round-trip tests that need to identify a newly-imported project
 * whose name the import flow auto-generated (e.g. "Imported Project" with
 * collision suffix).
 */
export async function listProjectNames(api: APIRequestContext): Promise<string[]> {
  const token = await getAdminToken(api);
  const res = await api.get(`${BASE_URL}/api/projects`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok()) {
    throw new Error(`Listing projects failed: ${res.status()} ${await res.text()}`);
  }
  const body = (await res.json()) as Array<{ name: string }>;
  return body.map(p => p.name);
}

/**
 * Fetch the XML export of a project as a string. Hits the same authenticated
 * GET /api/projects/{name}/export that ProjectEditorComponent.onExport() calls
 * via HttpClient — but bypasses the browser's blob-download path, which gives
 * tests deterministic bytes. (Playwright's download.saveAs() can intermittently
 * write 0-byte files when the underlying download is a blob: URL anchor; this
 * helper avoids that capture path entirely while still exercising the same
 * server endpoint that ships in the response.)
 */
export async function exportProjectXml(
  api: APIRequestContext,
  projectName: string
): Promise<string> {
  const token = await getAdminToken(api);
  const res = await api.get(
    `${BASE_URL}/api/projects/${encodeURIComponent(projectName)}/export`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok()) {
    throw new Error(`Exporting project '${projectName}' failed: ${res.status()} ${await res.text()}`);
  }
  return res.text();
}

/** #648: import an exported project under a new name (ImportProject, as a file upload). */
export async function importProjectXml(api: APIRequestContext, xml: string, name: string): Promise<void> {
  const token = await getAdminToken(api);
  const res = await api.post(`${BASE_URL}/api/commands/ImportProject`, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: {
      input: { name: 'input.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ name })) },
      file: { name: 'project.xml', mimeType: 'application/xml', buffer: Buffer.from(xml, 'utf-8') },
    },
  });
  if (!res.ok()) {
    throw new Error(`Importing '${name}' failed: ${res.status()} ${await res.text()}`);
  }
}

/**
 * #633: a copy of a project in which the named items are linked to glossary terms. The glossary check makes
 * these links, and the e2e backend has no dictionary to run it with, so they go in through an import. The
 * last item with a name gets its links. Returns the copy's terms by name.
 */
export async function copyWithTermLinks(
  api: APIRequestContext, projectName: string, copyName: string, links: Record<string, string[]>
): Promise<Record<string, TermFixture>> {
  let xml = await exportProjectXml(api, projectName);
  const glossary = xml.slice(xml.indexOf('<glossary>'), xml.indexOf('</glossary>'));
  const refTo = (term: string) => {
    const entry = glossary.split('</term>').find(t => t.includes(`<name>${term}</name>`))!;
    return `<glossaryTermRef>${/<term [^>]*\bid="([^"]+)"/.exec(entry)![1]}</glossaryTermRef>`;
  };
  const NONE = '<glossaryTerms/>';
  for (const [item, terms] of Object.entries(links)) {
    const at = xml.lastIndexOf(NONE, xml.lastIndexOf(`<name>${item}</name>`));
    xml = `${xml.slice(0, at)}<glossaryTerms>${terms.map(refTo).join('')}</glossaryTerms>${xml.slice(at + NONE.length)}`;
  }
  await importProjectXml(api, xml, copyName);
  const res = await api.get(`${BASE_URL}/api/projects/${encodeURIComponent(copyName)}/terms`,
    { headers: { Authorization: `Bearer ${await getAdminToken(api)}` } });
  const terms = await res.json() as Omit<TermFixture, 'projectName'>[];
  return Object.fromEntries(terms.map(t => [t.name, { id: t.id, version: t.version, name: t.name, projectName: copyName }]));
}

export async function createGoal(
  api: APIRequestContext,
  projectName: string,
  name: string,
  text = ''
): Promise<GoalFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditGoal', {
    projectName,
    name,
    text: text || name,
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { id: entity.id, version: entity.version, name: entity.name, projectName };
}

/**
 * #648: the id of the item whose page is open. The address holds the item's key, and the commands
 * that clean up after a test take its id.
 */
export async function itemIdFromUrl(api: APIRequestContext, url: string): Promise<number> {
  const match = /\/projects\/([^/]+)\/.*\/([A-Z]{2}-\w{6})(?:[?#]|$)/.exec(url);
  if (!match) {
    throw new Error(`No item key in URL: ${url}`);
  }
  const token = await getAdminToken(api);
  const res = await api.get(`${BASE_URL}/api/projects/${match[1]}/entities/by-key/${match[2]}`,
    { headers: { Authorization: `Bearer ${token}` } });
  return ((await res.json()) as { id: number }).id;
}

/** #648: an item's key, which its page's address ends with. `path` is its read, such as 'goals'. */
export async function itemKey(api: APIRequestContext, projectName: string, path: string, id: number): Promise<string> {
  const token = await getAdminToken(api);
  const res = await api.get(`${BASE_URL}/api/projects/${encodeURIComponent(projectName)}/${path}/${id}`,
    { headers: { Authorization: `Bearer ${token}` } });
  return ((await res.json()) as { entityKey: string }).entityKey;
}

/** Without the version, so that what the test changed on the goal since doesn't stop the cleanup. */
export async function deleteGoal(
  api: APIRequestContext,
  goal: GoalFixture
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'DeleteGoal', {
    projectName: goal.projectName,
    goalId: goal.id,
  });
}

/**
 * Update an existing goal via the EditGoal command, as another session would (passing goalId +
 * version triggers the update path; without them the same command creates). Reads its version
 * first: what was linked to the goal meanwhile has bumped it.
 */
export async function updateGoal(
  api: APIRequestContext,
  goal: GoalFixture,
  newName: string,
  newText?: string
): Promise<GoalFixture> {
  const token = await getAdminToken(api);
  const current = await api.get(`${BASE_URL}/api/projects/${encodeURIComponent(goal.projectName)}/goals/${goal.id}`,
    { headers: { Authorization: `Bearer ${token}` } });
  const result = await command(api, token, 'EditGoal', {
    projectName: goal.projectName,
    goalId: goal.id,
    version: ((await current.json()) as { version: number }).version,
    name: newName,
    text: newText ?? newName,
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { id: entity.id, version: entity.version, name: entity.name, projectName: goal.projectName };
}

export async function createGoalRelation(
  api: APIRequestContext,
  projectName: string,
  fromGoalName: string,
  toGoalName: string,
  relationType = 'Supports'
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'EditGoalRelation', {
    projectName,
    fromGoalName,
    toGoalName,
    relationType,
  });
}

/** #577: tags a goal with a flat project tag (e.g. `constraint`), creating the tag if needed. */
export async function tagGoal(
  api: APIRequestContext,
  projectName: string,
  goalId: number,
  value: string
): Promise<void> {
  const token = await getAdminToken(api);
  const tag = await command(api, token, 'EditTag', { projectName, value });
  const tagId = (tag['entity'] as { id: number }).id;
  await command(api, token, 'AssignTag', { tagId, entityType: 'Goal', entityId: goalId });
}

export async function createStory(
  api: APIRequestContext,
  projectName: string,
  name: string,
  storyTypeName = 'Success',
  text = '',
  primaryActorName?: string
): Promise<StoryFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditStory', {
    projectName,
    name,
    text: text || name,
    storyTypeName,
    ...(primaryActorName ? { primaryActorName } : {}),
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { id: entity.id, version: entity.version, name: entity.name, projectName };
}

/** Rename or rewrite a story, as another session would. Reads its version first. */
export async function updateStory(
  api: APIRequestContext,
  story: StoryFixture,
  change: { name?: string; text?: string }
): Promise<StoryFixture> {
  const version = await getStoryVersion(api, story);
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditStory', {
    projectName: story.projectName, storyId: story.id, version, name: change.name ?? story.name,
    ...(change.text != null ? { text: change.text } : {}),
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { ...story, version: entity.version, name: entity.name };
}

/** Without the version, like `deleteGoal`. */
export async function deleteStory(
  api: APIRequestContext,
  story: StoryFixture
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'DeleteStory', {
    projectName: story.projectName,
    storyId: story.id,
  });
}

export async function addActorToStory(
  api: APIRequestContext,
  projectName: string,
  storyId: number,
  actorId: number
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'AddActorToActorContainer', {
    projectName,
    actorContainerId: storyId,
    actorId,
    containerType: 'Story',
  });
}

export async function addActorToUseCase(
  api: APIRequestContext,
  projectName: string,
  useCaseId: number,
  actorId: number
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'AddActorToActorContainer', {
    projectName,
    actorContainerId: useCaseId,
    actorId,
    containerType: 'UseCase',
  });
}

export async function addGoalToUseCase(
  api: APIRequestContext,
  projectName: string,
  useCaseId: number,
  goalId: number
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'AddGoalToGoalContainer', {
    projectName,
    goalContainerId: useCaseId,
    goalId,
    // Required by AddGoalToGoalContainerInput, and the value the SPA sends
    // (use-case-editor.ts). ProjectCommandRegistrar resolves it case-insensitively to pick
    // the container out of the named type. Omitting it fails with 422 "containerType: must not be
    // blank". As of #189 the Actor and Story container inputs carry the same required field, so the
    // addActorTo*/addStoryTo* helpers below set it too.
    containerType: 'UseCase',
  });
}

export async function addGoalToActor(
  api: APIRequestContext,
  projectName: string,
  actorId: number,
  goalId: number
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'AddGoalToGoalContainer', {
    projectName,
    goalContainerId: actorId,
    goalId,
    containerType: 'Actor',
  });
}

export async function addStoryToUseCase(
  api: APIRequestContext,
  projectName: string,
  useCaseId: number,
  storyId: number
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'AddStoryToStoryContainer', {
    projectName,
    storyContainerId: useCaseId,
    storyId,
    containerType: 'UseCase',
  });
}

export async function addScenarioToUseCase(
  api: APIRequestContext,
  projectName: string,
  useCaseId: number,
  scenarioId: number
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'AddScenarioToUseCase', {
    projectName,
    useCaseId,
    scenarioId,
  });
}

export async function setPrimaryScenarioOnUseCase(
  api: APIRequestContext,
  projectName: string,
  useCaseId: number,
  scenarioId: number
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'SetPrimaryScenarioOnUseCase', {
    projectName,
    useCaseId,
    scenarioId,
  });
}

export async function createActor(
  api: APIRequestContext,
  projectName: string,
  name: string,
  text = ''
): Promise<ActorFixture> {
  const token = await getAdminToken(api);
  // EditActor takes the text as description; #579 found the old `text` key was ignored.
  const result = await command(api, token, 'EditActor', {
    projectName,
    name,
    ...(text ? { description: text } : {}),
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { id: entity.id, version: entity.version, name: entity.name, projectName };
}

/** #630 */
export async function updateActor(
  api: APIRequestContext,
  actor: ActorFixture,
  change: { name?: string; text?: string; kind?: 'PERSON' | 'SYSTEM' }
): Promise<ActorFixture> {
  const version = await getActorVersion(api, actor);
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditActor', {
    projectName: actor.projectName, actorId: actor.id, version, name: change.name ?? actor.name,
    ...(change.text != null ? { description: change.text } : {}), ...(change.kind ? { kind: change.kind } : {}),
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { ...actor, version: entity.version, name: entity.name };
}

/** #584: a solution element; kind is SYSTEM, CONTAINER, COMPONENT or MODULE, and parentId is required below a system. */
export async function createSolutionElement(
  api: APIRequestContext,
  projectName: string,
  name: string,
  kind: 'SYSTEM' | 'CONTAINER' | 'COMPONENT' | 'MODULE',
  parentId: number | null = null,
): Promise<{ id: number; version: number; name: string }> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditSolutionElement', { projectName, name, kind, parentId });
  return result['entity'] as { id: number; version: number; name: string };
}

/** #585: a relationship between two ends, each an Actor or a SolutionElement; #586 citing use cases. */
export async function createModelRelationship(
  api: APIRequestContext,
  projectName: string,
  from: { type: 'Actor' | 'SolutionElement'; id: number },
  to: { type: 'Actor' | 'SolutionElement'; id: number },
  description = '',
  technology = '',
  useCaseIds: number[] = [],
): Promise<{ id: number; version: number; name: string }> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditModelRelationship', {
    projectName, fromType: from.type, fromId: from.id, toType: to.type, toId: to.id, description, technology,
    ...(useCaseIds.length ? { useCaseIds } : {}),
  });
  return result['entity'] as { id: number; version: number; name: string };
}

/**
 * Create a use case. primaryActorName is required by the backend (primary_actor_id NOT NULL).
 * If the actor doesn't exist in the project, the backend creates it automatically.
 */
export async function createUseCase(
  api: APIRequestContext,
  projectName: string,
  name: string,
  text = '',
  primaryActorName = 'E2E Actor'
): Promise<UseCaseFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditUseCase', {
    projectName,
    name,
    text: text || name,
    primaryActorName,
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { id: entity.id, version: entity.version, name: entity.name, projectName };
}

export async function deleteUseCase(
  api: APIRequestContext,
  uc: UseCaseFixture
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'DeleteUseCase', {
    projectName: uc.projectName,
    useCaseId: uc.id,
    version: uc.version,
  });
}

export async function getUseCaseVersion(
  api: APIRequestContext,
  uc: UseCaseFixture
): Promise<number> {
  const token = await getAdminToken(api);
  const res = await api.get(
    `${BASE_URL}/api/projects/${encodeURIComponent(uc.projectName)}/use-cases/${uc.id}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok()) return uc.version;
  const data = await res.json() as { version: number };
  return data.version;
}

/**
 * Give a use case's primary scenario the named plain steps (#325). Returns the scenario id, so a
 * test can read the steps back with getScenarioStepCount.
 */
export async function addStepsToUseCaseScenario(
  api: APIRequestContext,
  uc: UseCaseFixture,
  stepNames: string[]
): Promise<number> {
  const token = await getAdminToken(api);
  const res = await api.get(
    `${BASE_URL}/api/projects/${encodeURIComponent(uc.projectName)}/use-cases/${uc.id}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const useCase = await res.json() as { scenarioId: number; scenarioName: string };
  await command(api, token, 'EditScenario', {
    projectName: uc.projectName,
    scenarioId: useCase.scenarioId,
    name: useCase.scenarioName,
    steps: stepNames.map(name => ({ name, text: name, scenarioTypeName: 'Primary', isScenario: false })),
  });
  return useCase.scenarioId;
}

/**
 * #476: replace a scenario's steps with plain steps named `stepNames` (via EditScenario) and
 * return their ids, in order.
 */
export async function setScenarioSteps(
  api: APIRequestContext,
  scenario: ScenarioFixture,
  stepNames: (string | { name: string; actorRole?: string; actorName?: string })[]
): Promise<number[]> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditScenario', {
    projectName: scenario.projectName,
    scenarioId: scenario.id,
    name: scenario.name,
    // #576: a step can carry an actor role (PRIMARY_ACTOR, SYSTEM, NAMED with actorName).
    steps: stepNames.map(step => ({
      ...(typeof step === 'string' ? { name: step } : step),
      scenarioTypeName: 'Primary', isScenario: false,
    })),
  });
  const entity = result['entity'] as { steps: { id: number }[] };
  return entity.steps.map(step => step.id);
}

/** #505: replace a scenario's steps with existing steps, by id, so the steps are shared. */
export async function useExistingSteps(
  api: APIRequestContext,
  scenario: ScenarioFixture,
  stepIds: number[]
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'EditScenario', {
    projectName: scenario.projectName,
    scenarioId: scenario.id,
    name: scenario.name,
    steps: stepIds.map(stepId => ({ stepId })),
  });
}

export async function getScenarioStepCount(
  api: APIRequestContext,
  projectName: string,
  scenarioId: number
): Promise<number> {
  const token = await getAdminToken(api);
  const res = await api.get(
    `${BASE_URL}/api/projects/${encodeURIComponent(projectName)}/scenarios/${scenarioId}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await res.json() as { steps: unknown[] };
  return data.steps.length;
}

export async function createScenario(
  api: APIRequestContext,
  projectName: string,
  name: string,
  scenarioTypeName = 'Primary',
  text = ''
): Promise<ScenarioFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditScenario', {
    projectName,
    name,
    text: text || name,
    scenarioTypeName,
    steps: [],
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { id: entity.id, version: entity.version, name: entity.name, projectName };
}

export async function deleteScenario(
  api: APIRequestContext,
  scenario: ScenarioFixture
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'DeleteScenario', {
    projectName: scenario.projectName,
    scenarioId: scenario.id,
    version: scenario.version,
  });
}

export async function getScenarioVersion(
  api: APIRequestContext,
  scenario: ScenarioFixture
): Promise<number> {
  const token = await getAdminToken(api);
  const res = await api.get(
    `${BASE_URL}/api/projects/${encodeURIComponent(scenario.projectName)}/scenarios/${scenario.id}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok()) return scenario.version;
  const data = await res.json() as { version: number };
  return data.version;
}

/** Fetches the current version of a story (needed after saves that increment the version). */
export async function getStoryVersion(
  api: APIRequestContext,
  story: StoryFixture
): Promise<number> {
  const token = await getAdminToken(api);
  const res = await api.get(
    `${BASE_URL}/api/projects/${encodeURIComponent(story.projectName)}/stories/${story.id}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok()) return story.version;
  const data = await res.json() as { version: number };
  return data.version;
}

/** Fetches the current version of an actor (needed after saves that increment the version). */
export async function getActorVersion(
  api: APIRequestContext,
  actor: ActorFixture
): Promise<number> {
  const token = await getAdminToken(api);
  const res = await api.get(
    `${BASE_URL}/api/projects/${encodeURIComponent(actor.projectName)}/actors/${actor.id}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok()) return actor.version; // fall back to stored version on error
  const data = await res.json() as { version: number };
  return data.version;
}

export async function deleteActor(
  api: APIRequestContext,
  actor: ActorFixture
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'DeleteActor', {
    projectName: actor.projectName,
    actorId: actor.id,
    version: actor.version,
  });
}

/**
 * Create a user via the EditUser command. The user will persist across test runs
 * since there is no DeleteUser command. Use e2e-user-* username prefixes with timestamps.
 */
export async function createUser(
  api: APIRequestContext,
  username: string,
  name: string,
  password: string,
  roleName = 'ProjectUserRole',
  mustChangePassword = false
): Promise<UserFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditUser', {
    id: null,
    version: 0,
    username,
    name,
    emailAddress: `${username}@example.com`,
    phoneNumber: '',
    organizationName: 'E2E Test Org',
    editable: true,
    password,
    repassword: password,
    // #381: the user must choose a new password at their first sign-in.
    mustChangePassword,
    userRoleNames: [roleName],
    userRolePermissionNames: { [roleName]: [] },
  });
  const entity = result['entity'] as { id: number; version: number; username: string };
  return { id: entity.id, version: entity.version, username: entity.username };
}

/**
 * Set a user's display name, re-fetching the current version to avoid optimistic-lock conflicts.
 */
export async function setUserName(
  api: APIRequestContext,
  username: string,
  name: string
): Promise<void> {
  const token = await getAdminToken(api);
  const res = await api.get(
    `${BASE_URL}/api/users/${encodeURIComponent(username)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok()) throw new Error(`getUser ${username} failed: ${res.status()}`);
  const user = await res.json() as {
    id: number; version: number; username: string;
    emailAddress?: string | null; phoneNumber?: string | null;
    organizationName?: string | null; roles: string[];
    permissionsByRole?: Record<string, string[]> | null;
  };
  await command(api, token, 'EditUser', {
    id: user.id,
    version: user.version,
    username: user.username,
    name,
    emailAddress: user.emailAddress ?? null,
    phoneNumber: user.phoneNumber ?? null,
    organizationName: user.organizationName ?? null,
    editable: true,
    userRoleNames: user.roles,
    userRolePermissionNames: user.permissionsByRole ?? {},
  });
}

/**
 * Fetch the display name of a user by username.
 */
export async function getUserName(
  api: APIRequestContext,
  username: string
): Promise<string> {
  const token = await getAdminToken(api);
  const res = await api.get(
    `${BASE_URL}/api/users/${encodeURIComponent(username)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok()) throw new Error(`getUser ${username} failed: ${res.status()}`);
  const user = await res.json() as { name?: string };
  return user.name ?? '';
}

/**
 * Add an issue to an entity (goal, story, etc.) via the EditIssue command.
 * Returns the created issue's id so tests can add positions to it.
 */
export async function addIssue(
  api: APIRequestContext,
  projectName: string,
  entityType: string,
  entityId: number,
  text: string,
  mustBeResolved = false,
  severity?: 'LOW' | 'MEDIUM' | 'HIGH'
): Promise<IssueFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditIssue', {
    projectName,
    entityType,
    entityId,
    text,
    mustBeResolved,
    // #271: omitted means the server default (MEDIUM).
    ...(severity ? { severity } : {}),
  });
  const entity = result['entity'] as { id: number };
  return { id: entity.id, projectName };
}

/**
 * Add a position to an issue via the EditPosition command.
 * Returns the created position's id so tests can add arguments to it.
 */
export async function addPosition(
  api: APIRequestContext,
  projectName: string,
  issueId: number,
  text: string
): Promise<PositionFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditPosition', {
    projectName,
    issueId,
    text,
  });
  const entity = result['entity'] as { id: number };
  return { id: entity.id, issueId, projectName };
}

/**
 * Add a note to an entity (goal, story, etc.) via the EditNote command.
 * Returns the created note's id so tests can target it directly.
 */
export async function addNote(
  api: APIRequestContext,
  projectName: string,
  entityType: string,
  entityId: number,
  text: string
): Promise<NoteFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditNote', {
    projectName,
    entityType,
    entityId,
    text,
  });
  const entity = result['entity'] as { id: number };
  return { id: entity.id, projectName };
}

/**
 * Add an argument to a position via the EditArgument command.
 * supportLevel must match the SupportLevel enum (For, StronglyFor, Against, StronglyAgainst, Neutral).
 */
export async function addArgument(
  api: APIRequestContext,
  projectName: string,
  positionId: number,
  text: string,
  supportLevel = 'For'
): Promise<ArgumentFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditArgument', {
    projectName,
    positionId,
    text,
    supportLevel,
  });
  const entity = result['entity'] as { id: number };
  return { id: entity.id, positionId, projectName };
}

export async function getPreferences(
  api: APIRequestContext
): Promise<PreferencesFixture> {
  const token = await getAdminToken(api);
  const res = await api.get(`${BASE_URL}/api/user-preferences`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok()) throw new Error(`getPreferences failed: ${res.status()}`);
  return res.json() as Promise<PreferencesFixture>;
}

export async function savePreferences(
  api: APIRequestContext,
  prefs: PreferencesFixture
): Promise<void> {
  const token = await getAdminToken(api);
  const res = await api.put(`${BASE_URL}/api/user-preferences`, {
    data: prefs,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok()) throw new Error(`savePreferences failed: ${res.status()}`);
}

export async function createTerm(
  api: APIRequestContext,
  projectName: string,
  name: string,
  text = '',
  canonicalTermId: number | null = null
): Promise<TermFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditGlossaryTerm', {
    projectName,
    termId: null,
    name,
    text: text || null,
    canonicalTermId,
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { id: entity.id, version: entity.version, name: entity.name, projectName };
}

/** Renames a term, or changes its definition, as someone else would. */
export async function updateTerm(api: APIRequestContext, term: TermFixture, change: { name?: string; text?: string }): Promise<void> {
  await command(api, await getAdminToken(api), 'EditGlossaryTerm', { projectName: term.projectName, termId: term.id, ...change });
}

export async function deleteTerm(
  api: APIRequestContext,
  term: TermFixture
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'DeleteGlossaryTerm', {
    projectName: term.projectName,
    termId: term.id,
  });
}

export interface GlossaryTermDetail {
  id: number;
  version: number;
  name: string;
  // GlossaryTermDto on the server is annotated @JsonInclude(NON_NULL),
  // which means any null field is OMITTED from the JSON entirely rather
  // than serialized as `"field": null`. We model that here as an optional
  // property — it'll be `undefined` (not `null`) when absent.
  text?: string;
  createdBy?: string;
  canonicalTermId?: number;
  canonicalTermName?: string;
  alternateTerms?: { entityType: string; id: number; name: string }[];
  referers?: { entityType: string; id: number; name: string }[];
  /** #348: per synonym, the referers whose name or text still says it (detail only). */
  synonymUses?: {
    synonymId: number;
    synonymName: string;
    referers: { entityType: string; id: number; name: string }[];
  }[];
}

/**
 * GET /api/projects/{name}/terms/{termId} — fetches the detail DTO for a term,
 * including the alternateTerms[] (terms that reference this one as canonical)
 * and referers[]. Returns the parsed JSON; throws if the call is non-2xx.
 */
export async function getTermDetail(
  api: APIRequestContext,
  projectName: string,
  termId: number
): Promise<GlossaryTermDetail> {
  const token = await getAdminToken(api);
  const res = await api.get(
    `${BASE_URL}/api/projects/${encodeURIComponent(projectName)}/terms/${termId}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok()) {
    throw new Error(`getTermDetail failed: ${res.status()} ${await res.text()}`);
  }
  return res.json() as Promise<GlossaryTermDetail>;
}

export async function createReport(
  api: APIRequestContext,
  projectName: string,
  name: string,
  text = ''
): Promise<ReportFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditReportGenerator', {
    projectName,
    reportId: null,
    name,
    text: text || null,
  });
  const entity = result['entity'] as { id: number; version: number; name: string };
  return { id: entity.id, version: entity.version, name: entity.name, projectName };
}

export async function deleteReport(
  api: APIRequestContext,
  report: ReportFixture
): Promise<void> {
  const token = await getAdminToken(api);
  await command(api, token, 'DeleteReportGenerator', {
    projectName: report.projectName,
    reportId: report.id,
  });
}

export async function createNonUserStakeholder(
  api: APIRequestContext,
  projectName: string,
  name: string
): Promise<{ id: number }> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditNonUserStakeholder', { projectName, name, text: '' });
  return { id: (result['entity'] as { id: number }).id };
}

/**
 * Add a user stakeholder to a project with exactly the given permissions (#319). Keys are
 * `<entity interface FQN>[<Edit|Delete|Grant>]`, e.g. `com.rreganjr.requel.project.Goal[Edit]`.
 */
export async function addUserStakeholder(
  api: APIRequestContext,
  projectName: string,
  username: string,
  permissionKeys: string[]
): Promise<number> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'EditUserStakeholder', {
    projectName,
    username,
    teamName: null,
    permissionKeys,
    version: null,
  });
  return (result['entity'] as { id: number }).id;
}

export interface StakeholderDetail {
  id: number;
  version: number;
  name: string;
  userDetails?: { username: string; teamName?: string | null; permissionKeys: string[] } | null;
  nonUserDetails?: { text: string } | null;
}

/** #631: a stakeholder as admin reads it. */
export async function getStakeholder(api: APIRequestContext, projectName: string, id: number): Promise<StakeholderDetail> {
  const token = await getAdminToken(api);
  const res = await api.get(`${BASE_URL}/api/projects/${encodeURIComponent(projectName)}/stakeholders/${id}`,
    { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok()) throw new Error(`getStakeholder failed: ${res.status()} ${await res.text()}`);
  return await res.json() as StakeholderDetail;
}

/**
 * #631: change a stakeholder as admin, from outside the page: a project user by username (what isn't
 * given stays as it is), or one without an account by id.
 */
export async function editStakeholder(api: APIRequestContext, projectName: string, who: string | number,
                                      change: { teamName?: string; permissionKeys?: string[]; text?: string }): Promise<void> {
  const token = await getAdminToken(api);
  if (typeof who === 'number') {
    const now = await getStakeholder(api, projectName, who);
    await command(api, token, 'EditNonUserStakeholder', { projectName, stakeholderId: who, name: now.name, version: now.version, ...change });
    return;
  }
  const res = await api.get(`${BASE_URL}/api/projects/${encodeURIComponent(projectName)}/stakeholders`,
    { headers: { Authorization: `Bearer ${token}` } });
  const now = (await res.json() as StakeholderDetail[]).find(s => s.userDetails?.username === who)!;
  await command(api, token, 'EditUserStakeholder',
    { projectName, username: who, teamName: now.userDetails!.teamName ?? null, version: now.version, ...change });
}

export interface DictionaryWordFixture {
  id: number;
  lemma: string;
}

/** Add a word to a project's dictionary as admin (#319). */
export async function addProjectDictionaryWord(
  api: APIRequestContext,
  projectName: string,
  lemma: string
): Promise<DictionaryWordFixture> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'AddProjectDictionaryWord', { projectName, lemma });
  return result['entity'] as DictionaryWordFixture;
}

/**
 * Best-effort removal of an installation-wide word by lemma (#319), for teardown: an
 * installation word is visible in every project, so a leaked one would leak into other runs.
 */
export async function removeInstallDictionaryWordByLemma(
  api: APIRequestContext,
  lemma: string
): Promise<void> {
  const token = await getAdminToken(api);
  try {
    const res = await api.get(`${BASE_URL}/api/admin/dictionary`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const words = (await res.json()) as DictionaryWordFixture[];
    for (const w of words.filter(w => w.lemma.toLowerCase() === lemma.toLowerCase())) {
      await command(api, token, 'DeleteInstallDictionaryWord', { wordId: w.id });
    }
  } catch (err) {
    console.warn(`[e2e cleanup] removeInstallDictionaryWordByLemma(${lemma}) failed: ${err}`);
  }
}

/** #500: take a named baseline of a project; returns its id. */
export async function createBaseline(
  api: APIRequestContext,
  projectName: string,
  name: string
): Promise<number> {
  const token = await getAdminToken(api);
  const result = await command(api, token, 'CreateBaseline', { projectName, name });
  return (result['entity'] as { id: number }).id;
}

/**
 * #503: a document import that is already ready for review, with canned candidates (two goals, an
 * actor, a use case with steps, a glossary term), from the dev-profile fixture endpoint: the e2e
 * server runs with AI off, so nothing could extract them. #511: mode PROPOSE makes a draft from an
 * idea instead (an actor, a goal, an inferred story and an inferred term). #587: mode MODEL
 * proposes a model of the project: the system, a web app and a database, an external email
 * system, and relationships from its first actor and between the containers.
 */
export async function createImportFixture(api: APIRequestContext, projectName: string,
                                          mode: 'EXTRACT' | 'PROPOSE' | 'MODEL' = 'EXTRACT'): Promise<number> {
  const res = await api.post(`${BASE_URL}/api/dev/import-fixture?projectName=${encodeURIComponent(projectName)}`
    + `&mode=${mode}`);
  if (!res.ok()) {
    throw new Error(`Import fixture failed: ${res.status()} ${await res.text()}`);
  }
  return ((await res.json()) as { sessionId: number }).sessionId;
}

/**
 * #563: upload a file to StartDocumentImport as the UI does (multipart, the file part beside an
 * input part), as admin. Returns the status and body rather than throwing, so a refusal can be
 * checked.
 */
export async function uploadImportFile(api: APIRequestContext, projectName: string,
                                       file: { name: string; mimeType: string; buffer: Buffer }):
  Promise<{ status: number; body: string }> {
  const token = await getAdminToken(api);
  const res = await api.post(`${BASE_URL}/api/commands/StartDocumentImport`, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: {
      input: { name: 'input.json', mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ projectName })) },
      file,
    },
  });
  return { status: res.status(), body: await res.text() };
}
