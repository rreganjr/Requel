# #516 — Domains: wizard domain checkboxes and Add domain on a project

https://github.com/rreganjr/Requel/issues/516

Branch `516-domain-wizard-add-domain` from `release/2.2`, PR to `release/2.2`. Size 5
(re-estimated from 3 at review, for the export and hiding a domain). Fourth child of the domains
epic (#513), after #515.

## Summary

A new `AddDomain` command applies a domain to a project: it copies the domain's base set (as
#515's option position copies a bundle) and raises the domain's first questions as issues. The
project records which domains, at which versions, it has. The new-project wizard gets a Domains
step with a checkbox per loaded domain, and the project overview lists the applied domains with an
"Add domain" action. The applied domains go in the project XML export. A system administrator can
hide a domain so it is no longer offered, without changing the projects that have it.

## Review decisions (2026-12-07)

- **The wizard gets its own Domains step,** after Details (the project exists once Details
  commits). It is hidden when no domains are loaded. Committing it adds each checked domain.
- **Adding a domain at a later version applies that version.** The base set is copied again
  (linking and filling, as #515 does), any new first questions are raised, and the recorded version
  becomes the new one. Adding the same version again changes nothing.
- **Add domain needs what choosing an option needs:** `Annotation[Edit]` and `Edit` on each type the
  base set adds (#515's `RequiresAll`).
- **The gateway, MCP and CLI create a project with domains in two calls:** `EditProject`, then
  `AddDomain`. `AddDomain` is one new gateway command; the CLI's typed commands and MCP's typed tools
  pick it up from the descriptor catalog.
- **The applied domains are exported and imported (folded in).** The record carries the domain's
  key, name and version. Importing into a server that doesn't have the domain keeps the record: the
  overview shows it as not loaded, its open questions import too, and choosing an option is refused
  ("the domain 'web-app' isn't loaded") until an administrator loads it.
- **A system administrator can hide a domain (folded in).** A hidden domain is a soft delete on its
  `pods` row: it is no longer offered in the wizard or Add domain, and `AddDomain` refuses it, but
  projects that have it and their questions keep working. Per-organization visibility is left for
  later.
- **5 points.**

## What the tree has (from #514, #515)

- `Domain`, its questions and options; a domain's base set is computed in `DomainQueryService`
  (its entities in no option's bundle, without steps).
- `DomainBundleCopier.copy(project, domain, members, fragment, by)`: matches by name, fills gaps,
  copies tags, records provenance; `typesCreatedBy(members)`.
- `DomainQuestionRaiser.raise(project, domain, question, by)`: raises once per project.
- `RequiresAll`, and the resolver's up-front permission check.
- The new-project wizard (`project-editor.ts`): Details → Tags → optional "Start from an idea".
- The project overview (`project-workspace.ts`): panels for open issues, review status, next
  actions, assistants and corpus.

## Locked decisions

### Storage

- **V55** `project_domains`: `project_id` (FK `pods`, `ON DELETE CASCADE`), `domain_key`,
  `domain_name`, `domain_version`, `applied_at`, `applied_by_id`; unique (`project_id`,
  `domain_key`). The name is kept so a domain that isn't loaded still reads by its name.
- **V55** also adds `pods.domain_hidden` (`BIT NOT NULL DEFAULT 0`), used only by domains.
- Mapped as an element collection on `ProjectImpl` (`getAppliedDomains()`), so deleting a project
  removes its rows on H2 and MySQL alike.
- A domain that isn't loaded leaves its record; the overview shows it as not loaded.

### Export and import

- `project.xsd` (and the website copy): `<appliedDomains><appliedDomain key name version appliedAt
  appliedBy/></appliedDomains>` on the project. Export writes it; import restores it whether or not
  the server has the domain (`appliedBy` falls back to the importing user, as other `createdBy`s
  do). A round-trip test pins it, and the import of a domain the server lacks.

### Hiding a domain

- `HideDomain` command (input `domainKey`, `hidden`), `SystemAdmin` only, on the gateway allowlist.
  Hiding and showing again are both idempotent.
- Loading a later version of a hidden domain keeps it hidden (the loader carries the flag over when
  it replaces the old rows).
- `/api/domains` and MCP `listDomains` leave hidden domains out, except for a system administrator,
  who sees them marked hidden. `/api/domains/{key}` and `getDomain` still read a hidden domain, so a
  project's overview can link to it.
- `AddDomain` refuses a hidden domain (a field error on `domainKey`). Choosing an option of a hidden
  domain's question still works.
- The Domains page shows a Hidden tag and a Hide/Show toggle to system administrators.

### Domain base set

- `Domain.getBaseSet()` (the members in no option's bundle, steps excluded) moves the rule out of
  `DomainQueryService`, which then uses it, so the read and the copy can't disagree.

### `AddDomain` command

- Input: `projectName`, `domainKey`. Project-scoped, on the gateway allowlist.
- Unknown or hidden domain: refused as a field error on `domainKey`.
- Same version already recorded: `UNCHANGED`, nothing else happens.
- Otherwise: `copier.copy(project, domain, domain.getBaseSet(), "<version>/base", by)`, then
  `raiser.raise` for each top-level question in order, then the record is added (`ADDED`) or its
  version moved (`UPDATED`).
- The record keeps the domain's name at the time it was added.
- Result `AddDomainResultDto`: key, name, version, previous version, outcome, the number of entities
  created and linked, and the number of questions raised.
- Authorization: `RequiresAll(Annotation[Edit], Edit on each type in typesCreatedBy(base set))`,
  read without loading the domain's entities, as #515's resolver reads its option's types.

### Reads

- `GET /api/projects/{name}/domains`: the applied domains, each with key, name, applied version,
  loaded version (null when not loaded), whether it is hidden, applied at and by.
- No new gateway/MCP read (out of scope; `getDomain` already describes a domain).

### UI

- `DomainService` (Angular) wraps `/api/domains`, `/api/projects/{name}/domains` and `AddDomain`.
- Wizard Domains step, after Details and before Tags: one checkbox per loaded domain with its name
  and description. Commit adds each checked domain; a failure is shown on the step and the others
  still apply. Hidden when the list is empty or can't be read.
- Overview: a "Domains" panel listing each applied domain and its version, with "update available"
  when a later version is loaded, and an "Add domain" button (a dialog to pick a domain) for users
  who can edit annotations (an inline picker in the panel). Adding refreshes the panel and the
  open-issues summary.

## Steps

1. `Domain.getBaseSet()`; `DomainQueryService` uses it.
2. V55 and `ProjectImpl.getAppliedDomains()`.
3. `AddDomain` command, its input and result DTOs, registrar, gateway allowlist, authorization.
4. `GET /api/projects/{name}/domains`.
5. Export and import of the applied domains (`project.xsd`, JAXB, importer).
6. `HideDomain`, the hidden flag through the loader and the reads.
7. Angular: `DomainService`, the wizard step, the overview panel and dialog, the Domains page's
   Hidden tag and toggle.
8. Tests, then docs: `DOMAINS.md` ("Adding a domain to a project"), the website guide's projects
   page, CLAUDE.md if needed.

## Test plan

- `AddDomainIT` (requel-app, H2), with the fixture domain:
  - a project gets the base entities (Pages load fast, Visitor, Visitor finds the contact page, Site
    Visitor) and the first question as an open issue;
  - adding it again changes nothing (`UNCHANGED`, same counts, no new issue);
  - two domains whose base sets share a goal name link the one goal;
  - the project's domains read lists it; deleting the project removes its rows;
  - a later version: `UPDATED`, the new base goal added, the record at v2;
  - without `Goal[Edit]`, refused and nothing changes;
  - an unknown key is refused.
- `AddDomainIT` also covers hiding: a hidden domain is left out of the list (but listed, marked, for an admin), is
  still readable by key, is refused by `AddDomain`, still answers an open question, stays hidden
  when a later version loads; a non-admin can't hide one.
- `ProjectXmlStreamingRoundTripIT`: the applied domains round-trip; importing one the server lacks
  keeps the record and the overview read shows it as not loaded.
- `CommandGatewayIT`: `AddDomain` and `HideDomain` on the allowlist.
- Angular unit: the wizard step (hidden when empty; commit sends one `AddDomain` per checked
  domain), the overview panel (lists, update available, not loaded, the add dialog), the Domains
  page's toggle (shown to admins only).
- e2e `domains-516.e2e.ts`: load a domain through the API helper, create a project with it checked
  in the wizard, and see it in the overview panel and its first question in Open issues.

## Out of scope

- Removing a domain from a project (its entities are the project's by then; hiding the domain is the
  supported way to stop offering it).
- Per-organization domain visibility.
- A gateway/MCP read of a project's domains.
- An interactive Q&A in the wizard.

## Risks

- **The wizard's step order.** The Domains step goes between Details and Tags, so the e2e page
  objects that step through the wizard need the extra step (or it stays hidden when no domain is
  loaded, which is the case in the existing e2e runs unless a test loads one).
- **One transaction per AddDomain.** A large base set runs many nested commands; the bundled
  domains are small.

## Acceptance criteria → where

| AC | Where |
|---|---|
| Creating a project with the fixture domain checked gives its base entities and first questions as open issues | e2e `domains-516`, `AddDomainIT` |
| Adding the same domain twice changes nothing | `AddDomainIT` |
| Two domains whose base sets share a goal name link the one goal | `AddDomainIT` |
| The overview lists the applied domains | Angular unit, e2e `domains-516` |
