# #500 — Project baselines: snapshots, diff, restore as a new project

https://github.com/rreganjr/Requel/issues/500

Branch `500-baselines` from `release/2.2`, PR to `release/2.2`. Size 8.

## Summary

A baseline is a stored copy of the project's XML export, gzipped. Baselines are taken by hand,
by a daily job when the project has changed, and before an import writes over a project. Two
baselines, or a baseline and the project as it is now, can be compared. The comparison lists the
entities added, removed and changed, with word-level text changes, link changes, review-status
changes, and the issues opened and resolved between them. Any baseline can be downloaded, or
restored as a new project through the existing import.

Review against the tree: still needed. The ACs stand, with these changes:

- No API imports over an existing project today. `ImportProject` on REST, the gateway and the UI
  always creates a new one, so the PRE_IMPORT baseline is taken by the import command itself
  (decision 1).
- #501 put review status into the export, so the diff reports it (decision 3) and the daily job
  detects change from the export rather than the Emit fingerprint (decision 2).

The issue's comment asks that the diff be shaped so a later delta emit can reuse it.

## Locked decisions

1. **PRE_IMPORT is taken by `ImportProjectStreamingCommandImpl`** whenever it has an existing
   target project, before it writes anything. No new API. It's tested at the command level, and
   #503's document import can use it when it writes into a project.
2. **Change detection.** Each baseline stores two hashes:
   - the Emit fingerprint (`ProjectFingerprint`, #275), shown so an emitted spec can be matched
     to a baseline;
   - `export_sha256`, a SHA-256 of the uncompressed export XML. The daily job compares this one,
     so it notices everything the baseline holds, review status included. A save that changes
     nothing but the revision still counts as a change.
3. **The diff reports review-status changes** (#501), as `from` and `to` per entity.
4. **One ticket, one PR.**
5. **Who took it.** `created_by` is the user for MANUAL and PRE_IMPORT, and null for DAILY. The
   UI shows a null as "Requel".
6. **The diff works on the exports, not the live entities.** Both sides are parsed from XML: a
   stored baseline, or a fresh export for "now", which isn't stored. Entities are matched by
   element type and `id` attribute (`GOL_12`), which stays the same across baselines of one
   project. The types compared are:
   - goals, stories, actors, use cases, scenarios, steps, glossary terms and stakeholders;
   - per entity: name, text, review status, and links. Links are the `*Ref` children (goal,
     actor, story, scenario, step, primary actor) and goal relations.
   - issues are any annotation element with `mustBeResolved`. Each issue is reported as opened
     (absent before, present after), resolved (`dateResolved` empty before, set after), reopened
     (set before, empty after), or removed.
7. **Word diff in-house.** A small longest-common-subsequence diff over whitespace-separated
   tokens returns `EQUAL`, `ADDED` and `REMOVED` segments, merged when adjacent. Above 2,000
   tokens per side it falls back to one REMOVED and one ADDED segment. No new dependency.
8. **The daily job** is Requel's first `@Scheduled` job:
   - `@EnableScheduling` goes on a small `BaselineSchedulingConfig`, active only when
     `requel.baselines.daily.enabled=true`. It defaults to true and is false in
     `application-test.properties`;
   - it runs on `requel.baselines.daily.cron`, by default `0 17 3 * * *` (03:17 server time);
   - each project runs in its own transaction. One project's failure is logged and the job
     moves on;
   - the work lives in `BaselineService.runDaily()`, so a test calls it directly rather than
     waiting for the schedule.
9. **Retention.** Automatic baselines (DAILY and PRE_IMPORT) beyond `requel.baselines.auto.keep`
   (default 30) per project are pruned, oldest first, after each automatic baseline is taken.
   Named ones are never pruned, and naming an automatic baseline keeps it.
10. **Permissions:**
    - Create, Edit (rename) and Delete need `Project[Edit]`;
    - list, diff and download need read access to the project;
    - restore needs the `createProjects` role permission, like import, plus read access to the
      source project.
11. **Restore** imports the baseline's XML through `ImportProjectStreamingCommandImpl` as a new
    project. Its name is the one given, or else `<project> (<baseline name or date>)`. A taken
    name gets " (n)", as import already does.
12. **Storage.** Two tables. `project_baselines` holds the baseline's details, keyed by
    `project_id` with no FK to `projects`, like `ignored_findings`. `project_baseline_contents`
    holds the gzipped XML as a `LONGBLOB`, so listing baselines never reads it; on MySQL it goes
    with its baseline by `ON DELETE CASCADE`, and the store deletes it explicitly too, because
    the H2 test schema has no cascade. `DeleteProject` deletes a project's baselines through
    `BaselineStore.deleteForProject`, like the other per-project stores. `created_by_id` is a
    nullable FK to `users` with `ON DELETE SET NULL`. The sample project's 345 KB export gzips
    to 33 KB.
13. **The overview links to the page** with a "Baselines" header action next to Traceability.
14. **A fingerprint with no user signed in.** The daily job computes the Emit fingerprint with
    no user. `ProjectQueryController.toProjectDto` threw without one, so it now reads the user
    with `CurrentUserResolver.resolveOrNull()`. Folded in: `ProjectFingerprint` drops the
    project summary's `canDelete`, which is about the caller, not the content. Left in, two
    users got different fingerprints of the same project.

## Contract

- **Migration V47** creates `project_baselines`:
  - `id`, `project_id`;
  - `name` (`varchar(255)`, null for an automatic baseline);
  - `trigger_type` (`varchar(16)`: `MANUAL`, `DAILY`, `PRE_IMPORT`);
  - `created_by_id`, `date_created`;
  - `content_fingerprint`, `export_sha256` (`char(64)`), `size_bytes` (the gzipped size);
  - an index on `(project_id, date_created)`.

  and `project_baseline_contents` (`baseline_id`, `xml_gz` `LONGBLOB`).
- **Domain** (project-domain):
  - `Baseline`: id, project id, name, trigger, created by, created at, fingerprint, size;
  - `BaselineTrigger` enum;
  - `BaselineStore`: `save`, `find`, `list`, `latest`, `readXmlGz`, `rename`, `delete`,
    `pruneAutomatic(projectId, keep)` and `deleteForProject`;
  - `BaselineRecorder`, which takes a baseline. It's implemented by `BaselineService` in
    service-impl, where the export and the Emit fingerprint both are, and reached from the
    commands and the import through this interface.
- **Commands**, registered in `ProjectCommandRegistrar`, on the gateway allowlist with
  `@CommandDescription`:
  - `CreateBaseline(projectName, name)`, where the name is required, returns `BaselineDto`;
  - `EditBaseline(projectName, baselineId, name)` names or renames one;
  - `DeleteBaseline(projectName, baselineId)`;
  - `RestoreBaseline(projectName, baselineId, newName?)` returns the new `ProjectDto`.
- **DTOs:**
  - `BaselineDto(id, name, trigger, createdBy, createdAt, contentFingerprint, sizeBytes)`, where
    `createdBy` is the display name or null;
  - `BaselineDiffDto(from, to, entities, issues)`:
    - `from` and `to` are `BaselineRefDto(id, name, createdAt)`, and `to` is null for "now";
    - `entities` is a list of `EntityChangeDto(type, id, name, change, nameDiff, textDiff,
      linksAdded, linksRemoved, reviewStatusFrom, reviewStatusTo)`;
    - `change` is `ADDED`, `REMOVED` or `CHANGED`;
    - the two diffs are lists of `TextSegmentDto(op, text)`;
    - the links are lists of `EntityReferenceDto`;
    - entities are sorted by type, in the order of decision 6, then by id;
    - `issues` is a list of `IssueChangeDto(id, text, change, on)`, where `change` is
      `OPENED`, `RESOLVED`, `REOPENED` or `REMOVED`, and `on` holds the entities the issue is
      attached to;
  - `type` is the DTO's entity type name (`Goal`, `Story` and so on), and `id` is the numeric
    id, so a later delta emit (and #542's keys) can key on them.
- **REST** (`BaselineQueryController`):
  - `GET /api/projects/{name}/baselines` lists them, newest first;
  - `GET /api/projects/{name}/baselines/{id}/xml` downloads one, as
    `<project>-<name or date>.xml`;
  - `GET /api/projects/{name}/baselines/diff?from={id}&to={id|now}` compares;
  - each answers 404 for a missing project or baseline, and 403 without read access.
- **Gateway:**
  - `QueryGateway.listBaselines(projectName)` and `diffBaselines(projectName, from, to)` are
    defaults that throw where unsupported, as `getTraceability` does;
  - they're implemented in-process, in `GatewayQueryController` and in `RestQueryGateway`.
- **MCP:** `listBaselines` and `diffBaselines` tools, described in `QueryDescriptions` and kept
  in step by `McpToolCatalogLockstepIT`.
- **CLI:**
  - `requel baselines <project> [--format json]`;
  - `requel baseline-diff <project> <from> [<to>] [--format json]`, where `<to>` defaults to
    now. The text output lists one line per change, grouped by type, then the issue changes;
  - the commands go through `requel run`.

## Steps

1. **Migration V47**; the `Baseline` types; `JpaBaselineStore`; `DeleteProject` calls
   `deleteForProject`.
2. **`BaselineService`** (project-jpa):
   - `take(project, trigger, name, user)` runs the export command into a buffer, computes both
     hashes, gzips and saves, then prunes after an automatic baseline;
   - `runDaily()` compares each project's current `export_sha256` with its latest baseline's.
   The export is factored so the service can run it with no user or handler chain, without
   changing what it writes.
3. **The PRE_IMPORT hook** at the top of `ImportProjectStreamingCommandImpl.execute()` when the
   target already exists.
4. **Scheduling:** `BaselineSchedulingConfig` and the properties; off in tests.
5. **Commands** Create, Edit, Delete and Restore, with their authorization. Restore reads the XML
   and hands it to a new import command.
6. **Diff:** `BaselineDiff` (service-impl), which parses both exports with StAX into a neutral
   model, then compares them; `WordDiff`.
7. **Reads:** the REST controller, gateway, MCP tools and CLI commands.
8. **Angular:**
   - `BaselineService`;
   - `/projects/:name/baselines`, a data table with name (or "Automatic"), trigger, who, when
     and size, and row actions for rename, delete, download, restore and compare to now. "Take
     baseline" opens a name dialog. Two selected rows enable "Compare";
   - `/projects/:name/baselines/compare?from=&to=`, with changes grouped by type, each linking
     to the entity's editor (removed ones don't link). Text changes are shown inline, with
     ADDED and REMOVED segments styled. Link and review changes are listed under the entity,
     then the issue changes;
   - the overview's "Baselines" action.
9. **User guide:** a Baselines section.

## Test plan

- **`BaselineIT`** (H2, over the command API and once over the in-process gateway):
  - take, list and download, where the download imports as a new project;
  - rename, then delete;
  - a diff of the fixture: one entity added, one removed, one renamed, one text edit, one link
    added, one issue resolved, and one approval. Exactly those are reported;
  - a diff against "now" with no edits is empty;
  - restore makes a project whose export matches the baseline's, ids aside;
  - 403s without `Project[Edit]` for take, rename and delete, and without read access for list,
    diff and download;
  - 404s for an unknown baseline.
- **`BaselineDailyIT`** (in the service's package, so it can set `auto.keep` on the service rather
  needing a Spring context of its own): `runDaily()` baselines a changed project once and skips it on a second
  run with no edits. With `auto.keep=2`, a third automatic baseline prunes the oldest automatic
  one and leaves a named one.
- **PRE_IMPORT** (in `BaselineIT`): an import command given an existing target leaves a
  PRE_IMPORT baseline of that project's prior state.
- **Delete:** deleting the project removes its baselines (in `BaselineIT`).
- **`BaselineMigrationMySqlIT`** (Testcontainers): V47 applies, and a 256 KB blob round-trips.
- **Unit:**
  - `WordDiffTest`: insert, delete, replace, identical, empty, and the token cap;
  - `BaselineDiffTest`: on small XML fixtures, each change kind, issue reopen, and an unchanged
    entity that isn't reported.
- **`McpToolCatalogLockstepIT`** and `CommandGatewayIT` pick up the new tools and commands.
- **Angular:** specs for the list page (actions by permission, the compare selection, axe) and
  the compare page (grouping, segments, links, axe); a workspace spec for the action.
- **e2e `baselines-500`:** take a baseline, edit a goal's text, compare to now and see the
  change, restore as a new project, delete the baseline.

## Out of scope

- From the ticket: who made each change and the states between two baselines (#499); restoring
  in place; baselines in the project XML.
- Delta emit, the issue comment's follow-on, which this diff is shaped for.
- Diffing reports, tags, sources, dictionary words and assistant definitions. They are in the
  baseline and restore with it, but aren't compared.

## Risks

- **Job length:** each project's export runs in its own transaction, so one large project doesn't
  hold the others. With many projects, the job takes a while, but only once a night.
- **Memory:** the export is buffered in memory to hash it. That's fine at today's sizes (a few
  hundred KB).
- **H2 and MySQL blob types:** the column is mapped so H2's generated schema matches V47's
  `LONGBLOB`, and the MySQL IT checks a large value.
- **Ids are per project.** Comparing baselines from different projects isn't allowed: the diff
  takes one project name.
- **Found on the first CI run:** the new test files changed failsafe's class order, so a MySQL
  context started first. The static role-permission catalog then carried MySQL ids into H2, and
  merging those ids overwrote the wrong permission rows. This bug was already there. It is fixed
  in this ticket: permissions are looked up by name and created fresh. `UserRolePermissionCatalogIT`
  covers it.

## Acceptance criteria → where

| AC | Covered by |
|---|---|
| Taking a baseline stores the export and fingerprint; the download imports | `BaselineIT` |
| The daily job baselines a changed project once and skips an unchanged one | `BaselineDailyIT` |
| Importing over an existing project leaves a PRE_IMPORT baseline | `BaselineIT` |
| `auto.keep=2` prunes the oldest automatic and keeps named | `BaselineDailyIT` |
| The fixture diff reports exactly its changes | `BaselineIT`, `BaselineDiffTest` |
| A diff against now with no edits is empty | `BaselineIT` |
| Restore as new project matches the baseline | `BaselineIT`, e2e |
| 403 without `Project[Edit]` or read access | `BaselineIT` |
| DeleteProject removes its baselines | `BaselineIT` |
