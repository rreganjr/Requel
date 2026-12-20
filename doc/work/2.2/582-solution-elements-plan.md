# #582 Modeling: solution elements (systems, containers, components) as entities — plan

https://github.com/rreganjr/Requel/issues/582

## Summary

The solution side of a project as one new entity, the **solution element**: a software system, a
container, a component or a module, told apart by a fixed `kind` and arranged in a tree by a
parent link. It is a full project entity like an actor: a key (`SE-`), text, tags, approval
(#501), annotations, provenance, search, assistant review, export/import and the gateway (REST,
CLI, MCP). No UI in this child (#584 adds it).

Size 5. From the #383 epic (`doc/work/2.2/383-modeling-epic.md`).

## Locked decisions

### At review (Ron)

- **An agent inside the system is an element, not an actor.** No "part of the system" flag on
  Actor: actors stay people and outside systems, and the spike's Automated Assistant is a
  `SYSTEM` or `CONTAINER` element that #583 relates actors to. One way to model each thing keeps
  the C4 export (#585) unambiguous.
- **The project tree and sidebar wait for #584.** The sidebar is built from the tree, so a group
  now would show with no page behind it. #582 adds search, `getEntity`, `getEntityByKey` and the
  gateway reads; #584 adds the tree group with the pages.
- **Assistants:** the type joins the AI review's reviewable types and context packs, so the
  fallback review definition covers it, and the lexical assistant runs on edit, as for Actor. No
  new bundled definition.

### The entity (my calls)

| Field | Rule |
| --- | --- |
| `name` | required, unique among its siblings (case-insensitive), so two systems or two containers of one system can't share a name |
| `text` | optional description (what it is responsible for) |
| `kind` | `SYSTEM`, `CONTAINER`, `COMPONENT`, `MODULE`; fixed once created (moving never changes it) |
| `parent` | none for a `SYSTEM`; a `SYSTEM` for a `CONTAINER`; a `CONTAINER` for a `COMPONENT`; a `COMPONENT` or `MODULE` for a `MODULE` |
| `technology` | optional free text (e.g. "Spring Boot", "MySQL 8.4"); allowed on every kind, as C4 does |
| `external` | true only on a `SYSTEM` (someone else's system the project depends on) |
| `key` | `SE-` plus six characters (#542), backfilled like the others |

- `SolutionElement` (`project-domain`) extends the keyed, reviewable, annotatable text-entity
  interfaces; `SolutionElementImpl` (`project-jpa`) is a JPA entity in table `solution_elements`
  (`kind`, `technology`, `external`, `parent_id` self-FK) on the project, with `children` as the
  inverse side. No upward REFRESH cascade (the CLAUDE.md guardrail).
- **Project only.** Domains (#514) don't carry elements yet. `getSolutionElements()` is on
  `ProjectOrDomain`, where the other collections are, and a domain's is always empty.

### Commands

- `EditSolutionElement` (create when no id): name, text, kind, parentId, technology, external.
  Kind can't change on edit (refused saying so); the parent goes through Move.
- `MoveSolutionElement`: elementId, parentId (null for a system). Refuses a move into its own
  subtree.
- `DeleteSolutionElement`: deletes the element and every descendant, deepest first, clearing
  their annotations, tags and provenance links the way the other deletes do. `DeleteProject`
  deletes elements before anything they could point at.
- **Refusals name the rule**, e.g. "A CONTAINER must sit in a SYSTEM; Billing is a COMPONENT.",
  "Only a SYSTEM can be external; Web App is a CONTAINER.", "A SYSTEM has no parent.",
  "There is already a CONTAINER named API in Shop.".
- Authorization: `SolutionElement` Read/Edit/Delete permissions, created by
  `StakeholderPermissionsInitializer` from the entity class like the others, and given to the
  same stakeholders that hold Actor's (an implied rule, so existing projects' editors can edit
  elements without a manual grant).
- Registered in `ProjectCommandRegistrar`, allowlisted on the gateway, so REST, CLI and MCP get
  them; `UpsertFromSource` accepts the type (provenance).

### Reads

- `SolutionElementDto`: id, key, name, text, kind, parent (ref), children (refs), technology,
  external, version, review status, annotations, tags.
- `GET /api/projects/{name}/solution-elements` (flat, in tree order: each system, then its
  descendants depth first) and `/solution-elements/{id}`; `getEntity` and `getEntityByKey` know
  the type; search finds them; `getProjectContent` gets a `solutionElements` section and
  `getProjectModel` (#580) a `solutionElements` list with parent by key and name.

### Export and import

- `project.xsd` (and the published 2.1 copy): optional `<solutionElements>` after the existing
  sections, holding `<solutionElement kind="SYSTEM" id=… key=… external="false">` with `name`,
  `text`, `technology` and nested child `<solutionElement>`s, so the tree is the nesting. Older
  files without it import unchanged.
- Export writes systems by name, each with its descendants nested; import assembles
  parents before children and checks the level rules, reporting a broken file as an import error.

### Flyway

- `V58__solution_elements.sql`: the table, its FKs and indexes. (Permissions come from the
  initializer, not the migration.)

## Step-by-step

1. Domain interface, enum, JPA entity, repository finders, keys, registries (annotatable,
   taggable, provenance, ignorable), search.
2. Commands with the level rules, delete cascade, project delete; registrar, allowlist,
   permissions, migration.
3. DTOs and reads (controller, `getEntity`, content, model).
4. XSD, export, import draft/XML/mapper/assembler, round trip.
5. Assistants: reviewable type, context pack snapshot, lexical assistant on edit.
6. Tests, docs (`doc/architecture` model note, the MCP guide's tool list).

## Test plan

- `SolutionElementCommandsIT`: create a system with containers, components and modules; edit;
  move within the rules; each refusal with its message (container with no system, external
  container, module under a container, a system with a parent, sibling name clash, kind change,
  move into its own subtree); delete a system takes every descendant and their annotations and
  tags.
- `SolutionElementDeleteMySqlIT` (`@Testcontainers`, `DeleteProjectMySqlIT` pattern): the same
  deletes and a project delete on MySQL, so FK order shows.
- `ProjectXmlStreamingRoundTripIT`: a tree round-trips with kinds, technology, external, keys and
  nesting; an older file without `<solutionElements>` still imports (the existing fixtures).
- `ProjectSchemaNameLengthTest` / XSD validation over the export.
- Assistant: an edited element gets a lexical annotation (a misspelling), and an AI review run
  targets it with the fallback definition (stub model), like the Actor tests.
- `AuthorizationIT`: a reader can't edit or delete; an editor can.
- Gateway/MCP: the write tools exist with their schemas (`McpToolCatalogLockstepIT`), search and
  `getEntityByKey` find an element.
- `ProjectContentIT` / `ProjectModelIT` cases for the new sections.

## Out of scope

- Relationships (#583), UI and the project tree (#584), C4 views and Structurizr (#585),
  traceability (#586), AI proposal (#587), design/tasks report (#588).
- Code-level kinds (classes, functions), per the ticket.
- Solution elements in domains.

## Risks

- **Touchpoints.** A new entity type is registered in many places (keys, registries, search,
  `getEntity`, baselines, provenance, deletes, permissions). A lockstep test lists every
  registry and checks each knows `SolutionElement`, so a missed one fails in CI.
- **Self-referencing delete on MySQL:** children must be deleted before parents; the MySQL IT
  covers it.

## AC mapping

| AC | Covered by |
| --- | --- |
| Create, edit, move, delete and round-trip; deleting a system takes its descendants | `SolutionElementCommandsIT`, `SolutionElementDeleteMySqlIT`, `ProjectXmlStreamingRoundTripIT` |
| A container with no system, or an external container, is refused with why | `SolutionElementCommandsIT` |
| An older project file still imports | `ProjectXmlStreamingRoundTripIT` (existing fixtures) |
| Assistants raise annotations on an element | the assistant tests |
