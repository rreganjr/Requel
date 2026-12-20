# #514 — Domain type, file format and loader, browse-only view

https://github.com/rreganjr/Requel/issues/514

Branch `514-domain-type` from `release/2.2`, PR to `release/2.2`. Size 8. First child of the
domains epic (#513).

## Summary

Adds a `Domain`: a starter that ships as an XML file and is stored beside projects in `pods`. A
domain holds goals, actors, stories, use cases with scenarios and steps, and glossary terms, plus
a tree of questions whose options each name a bundle of those entities. Bundled files load at
startup, and a SystemAdmin can upload more. Anyone signed in can list domains and browse one. Applying
a domain to a project is #515; the wizard is #516; the format guide is #517.

## Review decisions (2026-12-06)

- **Names:** keep `pods`' existing unique key on (`type`, `name`). A domain may share a name with
  a project; two domains can't share a name. The domain key is unique among domains. No change to
  `pods`' unique key.
- **Assistants and annotations:** none on domain entities. Loading runs no analysis, and domain
  entities can't be annotated. Their copies get issues once a domain is applied to a project
  (#515).
- **8 points.**

## What the tree has

- `AbstractProjectOrDomain` maps `pods` with single-table inheritance on `type`; `ProjectImpl` is
  the only subclass. Every entity is parented by a `ProjectOrDomain`.
- `pods.version` is the JPA `@Version` column, so a domain's content version needs its own
  column.
- `pods` already has `created_by_id` nullable, so a domain loaded at startup has no creator.
- The project import reads each entity type with a StAX importer in `utils-jaxb` that matches its
  element name anywhere in the document, then an assembler attaches it to the project. The
  assemblers take a `Project`, but use only `ProjectOrDomain` methods.
- `doc/samples/project.xsd` is on the test classpath only; nothing validates against it at run
  time.
- Commands resolve the project as `entity.getProjectOrDomain() instanceof Project`, so a domain
  entity resolves to no project. `JpaProjectRepository.findById` doesn't check the owner.
- Gateway reads are all under `/api/gateway/query/projects/{name}/...`.
- `DomainAdminUserRole` exists but is switched off (its registration is commented out). It stays
  off; upload is SystemAdmin, as the issue says.
- Tags (`tags.project_id` → `pods`) can belong to a domain, so the `constraint` tag on a domain's
  goals needs no new table.

## Locked decisions

### Storage (V53)

- `pods.domain_key VARCHAR(100) NULL` and `pods.domain_version INT NULL`; a unique index on
  `domain_key` (NULL for projects, so MySQL allows any number).
- `domain_questions`: `id`, `domain_id` → `pods`, `parent_option_id` → `domain_options` (NULL
  for a top-level question), `ordinal`, `text`, `severity` (an `IssueSeverity` name).
- `domain_options`: `id`, `question_id` → `domain_questions`, `ordinal`, `text`.
- `domain_option_entities`: `option_id` → `domain_options`, `entity_type` (the annotatable
  discriminator string the registry uses), `entity_id`; primary key on all three.
- A question an option raises is a row whose `parent_option_id` is that option. The base set is
  computed, not stored: the domain's entities in no option's bundle.

### Model

- `DomainImpl extends AbstractProjectOrDomain`, with discriminator
  `com.rreganjr.requel.project.impl.DomainImpl`, `key` and `domainVersion`. `Domain` interface in
  `project-domain`. No stakeholders, teams, permissions or organization.
- `DomainQuestionImpl` and `DomainOptionImpl`, owned by the domain (questions cascade to options,
  options to raised questions). An option's bundle is a set of `(entityType, entityId)` pairs,
  resolved to entities on read.

### File format

- `domain.xsd` in `doc/samples/`, with `xs:include` of `project.xsd` (same namespace). Root
  `<domain key="web-application" version="1">` with `name`, `description` and the same entity
  sections a project has (`glossary`, `goals`, `actors`, `stories`, `scenarios`, `usecases`,
  `tags`), then `<questions>`.
- `<question severity="HIGH">` holds `<text>` and `<option>`s. An `<option>` holds `<text>`, an
  `<adds>` list of `<ref id="…"/>` (IDREFs to entities in the sections above), and nested
  `<question>`s it raises. Bundle members are referenced, never written inside the option, so the
  existing StAX importers read every entity unchanged.
- `domain.xsd` and `project.xsd` are copied onto the main classpath of `project-jpa` (as
  `requel-app` already copies them onto the test classpath), so `doc/samples` stays the single
  source. Publishing `domain.xsd` under `website/integration/` is #517.
- Entity `key` attributes in a domain file are ignored; domain entities get fresh keys (#542 keys
  are unique across the install).

### Loading

- `DomainLoader` (project-jpa) validates the bytes against `domain.xsd` first; any error refuses the
  file with every validation message and stores nothing.
- Same key and version as a loaded domain: skipped, nothing changes. Lower version: skipped, with
  a warning. Higher version: the old domain is removed and the new one stored, in one transaction.
- Entities go through the existing StAX importers and the assemblers, widened from `Project` to
  `ProjectOrDomain` (not the stakeholder or report assemblers; domains have neither). Questions
  come from a new `DomainQuestionStaxImporter`.
- Removal is `DomainRemover`: bulk deletes in foreign-key order (option entities, options,
  questions, tag assignments and tags, step and scenario join rows, steps, scenarios, use cases,
  stories, goal relations, goals, actors, terms, then the `pods` row). It doesn't go through
  `DeleteProject`, which is built around project commands, stakeholders and stores a domain
  doesn't have.
- Startup: an `ApplicationRunner` in `requel-app` loads `classpath*:domains/*.xml`. A bad bundled
  file is logged and skipped; startup goes on. (No bundled file ships in this ticket; #518 adds
  the first. The ITs use a test fixture.)
- Upload: a `LoadDomain` command (`contentBase64`, as #563 did for files), which requires SystemAdmin.
  It's not an analysis-invoking command. It comes through the command dispatcher, so REST
  (`POST /api/commands/LoadDomain`), the gateway and MCP all get it from its input schema; the
  CLI adds `requel domain load <file>`.

### Reads

- `GET /api/domains` (key, name, description, version, counts) and `GET /api/domains/{key}` (the
  base set by type, and the question tree with each option's bundle). Signed-in users; no
  project permission.
- Gateway `/api/gateway/query/domains` and `/domains/{key}`, MCP tools `list_domains` and
  `get_domain`, CLI `requel domains` and `requel domain <key>`.

### Isolation

- `findById` and every by-id or by-key lookup a project read or command uses refuses an entity
  whose owner isn't a `Project` (as not found). Project lists already query `ProjectImpl`.
- `DomainIsolationIT` loads the fixture and, with a domain entity's id and key, tries the project
  entity read, by-key read, search, traceability, an edit command and an annotation command:
  each answers not found or refuses, and the project list doesn't show the domain.

### Angular

- `/domains` (list) and `/domains/:key` (view) routes, a sidebar link for every signed-in user.
- The view shows the base set grouped by type, and the questions as a tree: each option with
  what it adds and the questions it raises. Browse-only; no edit or apply control.

## Steps

1. V53; `Domain`, `DomainImpl`, question and option entities; repository (`findDomains`,
   `findDomainByKey`); the `findById` owner check.
2. `domain.xsd`; classpath copy; `DomainQuestionStaxImporter`; assemblers widened to
   `ProjectOrDomain`.
3. `DomainLoader` (validate, skip, replace) and `DomainRemover`; startup runner.
4. `LoadDomain` command and input; read controller; gateway and MCP reads; CLI commands.
5. Angular: model, service, list and view pages, routes, sidebar link.
6. Docs: a short "Domains" section in the user guide (what a domain is, where to browse, who
   uploads), AUTH_ARCH (LoadDomain needs SystemAdmin), and the API inventory. The format guide is
   #517.

## Test plan

- **`DomainLoaderIT` (new):** the fixture loads; its entities, questions, options, bundles and
  base set read back as written; loading it again changes nothing (row counts and versions);
  version 2 of the fixture replaces version 1 (old entities and questions gone, new ones there);
  version 1 after version 2 is skipped; an invalid file (schema error, unknown IDREF) is refused
  with its messages and stores nothing.
- **`DomainLoaderMySqlIT` (Testcontainers subclass):** the replace path, since it deletes through
  join tables (the `DeleteProjectMySqlIT` pattern).
- **`DomainApiIT` (new):** list and get; 404 for an unknown key; `LoadDomain` as SystemAdmin
  succeeds, as a project user is 403; gateway reads.
- **`DomainIsolationIT` (new):** as above.
- **Unit:** the question importer; `DomainRemover` order; the assemblers on a domain.
- **CLI and MCP:** the new commands and tools against the fixture (existing test patterns).
- **Angular:** list and view specs (tree rendering, empty states), service spec, route spec, axe.
- **e2e:** the CI stack has no bundled domain, so the test uploads the fixture through the API
  helper as admin, then opens `/domains`, sees it, opens it and sees the question tree.

## Out of scope

- Applying a domain or an option to a project (#515); the wizard and Add domain (#516).
- The format guide and published schema (#517); the "Web application" domain (#518).
- Editing domains in the app; deleting a domain through the UI or API.
- `DomainAdminUserRole`.

## Risks

- **Replace deletes.** `DomainRemover` deletes through join tables that H2 and MySQL treat
  differently; the MySQL IT covers it. A project that applied an older version keeps its copies:
  #515 records provenance as data, not a foreign key to domain rows.
- **Leaks through lookups by id.** The `findById` check covers the common path; the isolation IT
  covers the other entry points. A query I miss would surface a domain entity only to someone
  who already has its id or key.
- **Schema on the classpath.** `project.xsd` becomes a runtime resource; it was test-only. The
  copy is wired through Maven resources from `doc/samples`, so there's still one source.
- **Size.** Loader, schema, reads on four surfaces and a UI. The bulk is in tests; if it runs
  long, the CLI and MCP reads are the piece to move to #516.

## Acceptance criteria → where

| AC | Where |
|---|---|
| A fixture domain file loads at startup; entities, questions, options and bundles read back as written | `DomainLoaderIT` (startup runner on the test classpath fixture) |
| The same key and version again changes nothing; a newer version replaces it | `DomainLoaderIT`, `DomainLoaderMySqlIT` |
| An invalid file is refused with the validation errors, and nothing is stored | `DomainLoaderIT` |
| A non-admin cannot upload (403) | `DomainApiIT` |
| No project read, list or command returns a domain or a domain's entities | `DomainIsolationIT` |
| The UI lists the domain and shows its question tree | Angular specs, e2e |
