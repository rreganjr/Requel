# #370 — Organization-level assistant definitions

https://github.com/rreganjr/Requel/issues/370

Branch `370-org-definitions` from `release/2.2`, PR to `release/2.2`. Size 8 (re-estimated from 5
at review).

## Summary

Adds an organization layer between the bundled definitions and a project's own. A SystemAdmin
writes organization definitions; every project in that organization sees them, and a project can
still customize one for itself. Resolution per key is bundled, then organization, then project.
A customization is always of the layer directly below it, and reverting it restores that layer.
Organization definitions are defaults, not locks: a project can customize or switch them off as it
can a bundled one.

## Review decisions (2026-12-05)

- **Build it in 2.2,** with the decisions recorded on the issue: SystemAdmin-only authoring, a
  project customizes the layer directly below it and revert restores that layer, no locking.
- **8 points.**

## What the tree has (from #264, #268 and #371)

- `assistant_definitions` (V31, V32, V35, V37): one row per key and owner. `project_id` NULL is
  bundled; `source` is BUNDLED or PROJECT; `forked_from_version` is the bundled version a fork
  came from; `lock_version` guards edits; unique (`definition_key`, `project_id`).
- `AssistantDefinitionStore` (assistant-core) resolves bundled then project per key, caches the
  resolved list per project, and implements `ProjectAssistantDefinitions` (project-domain):
  effective, find, bundled, create, own, importDefinition, edit, fork, revert, delete.
- Five commands (`Create/Edit/Fork/Revert/DeleteAssistantDefinition`) in
  `AssistantDefinitionCommandImpl` (project-jpa), with `AssistantDefinition[Edit]`, a project
  stakeholder permission. Reads are `GET /api/projects/{name}/definitions[/{key}]`.
- The run record stores each definition's key, version and source (`template_*`).
- Per-project switches (#268) are keyed by definition key.
- An organization is a named row (`organizations`: id, name, version), referenced by each project
  and user, listed by `GET /api/users/organizations`. It has no admin role and no page.
- Angular: `project-definitions.ts` (list) and `project-definition-editor.ts` (editor) under
  `/projects/:name/definitions`.

## Locked decisions

### Storage (V52)

- `assistant_definitions.organization_id BIGINT NULL`, indexed. An organization row has
  `project_id` NULL, `organization_id` set and `source` ORGANIZATION; a bundled row has both NULL.
- `assistant_definitions.forked_from_source VARCHAR(20) NULL`: which layer a customization came
  from (BUNDLED or ORGANIZATION). Existing project forks are backfilled to BUNDLED.
- The unique key becomes (`definition_key`, `project_id`, `organization_id`). As before, NULLs
  don't collide in MySQL, so the store still enforces one row per key and owner.
- `AssistantDefinition` (the record, 41 call sites) is unchanged: the organization id lives on the
  entity and is passed beside the record where a write needs it. `DefinitionSource` gains
  ORGANIZATION.

### Resolution

- For a project in organization O: bundled rows, then O's rows, then the project's rows, each
  overriding the one below by key. An organization-only key and a project-only key are added.
- `AssistantDefinitionRepository.findVisibleTo(projectId, organizationId)`;
  `findByProjectIdIsNull` becomes bundled-only (`...AndOrganizationIdIsNull`).
- The project's organization comes from a small SPI, `ProjectOrganizations.organizationOf(projectId)`
  in assistant-core, implemented in project-jpa with one JPQL query. A project with no
  organization sees bundled and its own, as today.
- **Cache:** still per project. A write to an organization's definitions clears the whole cache;
  `EditProject` changing a project's organization evicts that project
  (`ProjectAssistantDefinitions.organizationChanged(projectId)`).
- The catalog, `AnnotationSources` and `inEffectFor` read the resolved list, so they pick up the
  organization layer with no change of their own.

### Customization against the layer below

- **Project fork** copies the organization's row if O has the key, else the bundled one, and
  records `forked_from_version` and `forked_from_source`.
- **Project revert** deletes the project row: the organization's (or the bundled) definition is in
  effect again.
- **Project create** is refused for a key the bundled set or O has ("customize it instead").
- **Project delete** is for a project-only key; a key with a layer below is reverted instead.
- **Organization fork** copies the bundled row; **organization revert** restores it;
  **organization create** is refused for a bundled key, and for a key a project in O already has
  as its own (it would silently turn that definition into a customization: the error names the
  projects, to rename theirs first); **organization delete** is for an organization-only key, and
  projects that customized it keep their row as their own.
- **Newer below:** a customization whose `forked_from_source` layer now has a higher version shows
  "Organization v4 is newer" (or "Bundled v4"). If the layer below changed (O customized a key a
  project had forked from bundled), the project's definition shows "the organization now
  customizes this", so the project can revert to it or keep its own.

### Commands and permissions

- The five existing commands take `organizationName` as an alternative to `projectName` (exactly
  one). With `organizationName` the requirement is `RequiresSystemRole(SystemAdmin)` and the
  write goes to O's layer; otherwise nothing changes. MCP and the CLI get it through the input
  schemas.
- Organization writes use the same validation as project writes: field-level 422s,
  `executorBean` rejected, key rules, length cap, collisions within a task type across the
  organization's resolved set (bundled and O), and 409 on a stale `lockVersion`.
- Per-organization maximum: `requel.ai.definitions.max-per-organization`, default the same as
  per project.
- Reads: `GET /api/organizations/{name}/definitions[/{key}]`, SystemAdmin only, so anyone else
  gets 403 (AC). Project members keep seeing the organization's definitions as part of their
  project's effective list.

### Views and the run record

- `ProjectAssistantDefinitions.View` gains `organizationVersion` (O's version of the key, if any)
  and `forkedFromSource`; `bundledVersion` stays. `source` can be ORGANIZATION.
- The run record's `template_source` is ORGANIZATION for an organization definition (it records
  `definition.source()` already). The review read shows it.

### Export and import (#371)

- A project's export is unchanged: it carries the project's own rows, including their
  `forkedFromSource`.
- On import, a customization is of the destination's layer below: O's row when the destination
  project's organization has the key, else the bundled one, else it becomes the project's own (as
  #371 decided for an unknown key).

### Angular

- **Admin → Organizations** (`/admin/organizations`): the organizations, each linking to its
  definitions (`/admin/organizations/:name/definitions[/:key]`).
- The list and editor are the project ones, made scope-aware through route data
  (`scope: 'organization'`) and an `AssistantDefinitionsService` that targets either path. The
  organization list shows Bundled, Customized (of bundled) and the organization's own; Revert,
  Delete and "Bundled v4 is newer" as for a project.
- The project list shows each definition's layer: Bundled, Organization, Customized (with what it
  customizes) or This project's, and "Organization v4 is newer".
- The admin menu gains Organizations.

## Steps

1. V52; entity `organizationId` and `forkedFromSource`; `DefinitionSource.ORGANIZATION`;
   repository queries.
2. `ProjectOrganizations` SPI and its project-jpa implementation; resolution and cache in the
   store; `organizationChanged` from `EditProject`.
3. Store operations for the organization layer, and the project operations made layer-aware
   (fork, revert, create, delete, import, views).
4. Commands with `organizationName`, authorization, the inputs' schemas; reads controller.
5. Angular: service, admin organizations page, scope-aware list and editor, project list layers,
   routes and the route spec.
6. Docs: AI_ASSISTANT_SETUP (definitions section: the three layers, who authors, revert), website
   AI review guide, AUTH_ARCH (the SystemAdmin requirement).

## Test plan

- **Store (unit, `AssistantDefinitionStoreTest`):** resolution order; an organization-only key
  added; a project in another organization doesn't see O's; project fork of an organization key
  records ORGANIZATION; revert restores it; organization version past a fork shows newer; the
  layer below changing shows on the fork; organization create refused for a bundled key and for a
  project's own key; organization delete leaves projects' customizations as their own; cache
  cleared on an organization write and evicted on a project's organization change.
- **`OrganizationDefinitionsApiIT` (new):** a SystemAdmin creates, edits, forks, reverts and
  deletes organization definitions; field-level 422s as for a project; 409 on a stale version;
  a project user gets 403 on read and write; a project in O sees the definition, one outside
  doesn't; a project override wins for that project only; revert on the project restores O's.
- **Run record:** an analysis in a project of O records source ORGANIZATION and its version.
- **Export/import:** a fork of an organization definition imports as a customization of the
  destination's layer.
- **`ProjectDefinitionsApiIT`:** unchanged behaviour for a project with no organization.
- **Angular:** the organizations page, the scope-aware list and editor (organization and project),
  the project list's layer labels, axe passes; route spec.
- **e2e:** as admin, open Admin → Organizations, customize a bundled definition for an
  organization, see it on a project of that organization as Organization, customize it there,
  revert, and see the organization's again.

## Out of scope

- Organization roles or administrators other than SystemAdmin; an organization page beyond the
  list.
- Locking an organization definition.
- More layers (team, user); history beyond the current row and the version it came from.
- Carrying organization definitions in an export.

## Risks

- **Invalid after an organization change.** An organization write is validated against bundled
  and O, not against each project's own definitions; a project's own definition can end up
  colliding with a new organization one within a task type. The collision check on the project's
  next write catches it; the definitions page flags it the same way.
- **Cache staleness.** An organization write clears the whole cache; a project's organization
  change evicts it. Anything else that changes a project's organization (an import) goes through
  `EditProject` or creates the project, which has no cache entry yet.
- **Size.** The store's project operations become layer-aware; the bulk is in tests.

## Acceptance criteria → where

| AC | Where |
|---|---|
| An organization definition applies to every project in it and no other | Store test, `OrganizationDefinitionsApiIT` |
| A project override of an organization key wins for that project only | `OrganizationDefinitionsApiIT` |
| Project revert restores the organization version (or bundled) | Store test, IT, e2e |
| An organization change past a project fork's version shows on the fork | Store test, Angular spec |
| No organization authoring permission: 403 on read and write | `OrganizationDefinitionsApiIT` |
| Organization writes get the same field-level errors as project writes | `OrganizationDefinitionsApiIT` |
| The run record and review read show the organization source and version | Run-record IT |
