# #515 — Domain option position that applies its bundle, with branching

https://github.com/rreganjr/Requel/issues/515

Branch `515-domain-option-position` from `release/2.2`, PR to `release/2.2`. Size 8
(re-estimated from 5 at review, for the option ids, the version match and filling gaps). Third
child of the domains epic (#513), after #514 and #517.

## Summary

A domain question becomes an issue on the project, with one position per option and an Ignore
position. Resolving it with an option copies the option's bundle into the project, records the
domain and option as each copied entity's source, and raises the option's follow-on questions as
new issues. Options get an optional `id` in the file so a position can name its option across
versions.

## Review decisions (2026-12-07)

- **Options get an optional `id` attribute** in `domain.xsd`. A position names its option by the
  domain key, the version it was raised from and the option's ref: its `id`, or its path
  (`q1/o2/q1/o1`) when it has none.
- **A newer loaded version is used when the option still matches.** If the domain was reloaded at
  a later version, the position applies the loaded version's option with the same ref. A match by
  `id` is enough, since the author kept the id. A match by path also needs the question text and
  the option text to be unchanged. Otherwise the resolve is refused with a message naming the
  domain, both versions and the option.
- **Each question issue gets its option positions plus an Ignore position,** so #507's bulk
  "ignore" can clear questions that don't apply. Bulk "apply suggested fix" skips a question with
  more than one option as ambiguous, which it already does.
- **An existing entity with the same name is linked, and its gaps are filled.** Filling never
  overwrites or removes anything (see "Filling gaps").
- **8 points.**

## What the tree has

- #514: `DomainImpl` in `pods` (`domain_key`, `domain_version`); `domain_questions`,
  `domain_options` (no key column), `domain_option_entities`. Loading a newer version removes the
  old domain's rows (`DomainRemover`) and stores the new ones.
- #517: `domain-format` (`DomainSchema`, `DomainFileChecker`), `doc/guides/DOMAINS.md`, the
  web-shop example, `website/integration/2.1/domain.xsd`.
- Positions: entity per type on the `positions` table (`MergeStepsPosition` reuses the generic
  string columns), a resolver command registered in `PositionCommandRegistration`, an element in
  `project.xsd` and a case in `ProjectPositionAssembler` for export and import.
- `ResolveIssue` needs `Annotation[Edit]`. `BulkIssueResolver` resolves with the only non-Ignore
  position and skips an issue with more than one.
- #272 provenance: `external_sources` (per project, `source_system` + `external_id`) and
  `entity_source_links` (`DERIVED_FROM` or `CITES`, with a fragment), through `ProvenanceStore`.
- The project itself is annotatable (`Project`), so a question issue can be on the project.

## Locked decisions

### Format (domain-format, #517's guide)

- `<option id="...">`, optional, `xs:ID` (unique in the file, and in the same id space as the
  entities, so a `<ref>` to an option is already reported as naming no entity).
- `DomainFileChecker` and the guide cover it; the web-shop example gives its options ids.
  `website/integration/2.1/domain.xsd` follows (the test keeps it identical).

### Storage

- **V54** adds `domain_options.option_ref` (`VARCHAR(100) NULL`): the option's id, or its path.
  2.2 hasn't shipped, so only databases that ran a #514 build have domain rows without it; when
  the loader finds the same version already loaded with refs missing, it fills them from the file.
- `ApplyDomainOptionPosition` stores the domain key, the version and the option ref in the generic
  string columns, as `MergeStepsPosition` does, so `positions` needs no new column.

### Raising a question

- `DomainQuestionRaiser.raise(project, domain, question, by)`: an issue on the project with the
  question's text and severity, one `ApplyDomainOptionPosition` per option (the option's text) and
  an `IgnorePosition`.
- A question is raised once per project: if an issue on the project already has a position for
  one of its options, it isn't raised again, whether that issue is open or resolved.
- #516 calls the same raiser for a domain's first questions. Here, the tests raise the fixture's
  first question through it.

### Applying an option

- `ResolveIssueWithApplyDomainOptionPositionCommandImpl`, registered like the others. It finds the
  option (by version and ref, as decided above), then, through `DomainBundleCopier` (shared with
  #516's base set):
  - goals, actors, stories, use cases with their scenarios and steps, and glossary terms, created
    through the existing edit commands so permissions, analysis and audit apply as they do to any
    edit;
  - the links between them (story actors and goals, use case actors, goals and scenario, goal
    relations, step actors), resolved by name in the project after the copy;
  - the `constraint` tag on goals that carry it in the domain;
  - then the option's follow-on questions, through the raiser.
- Names match case-insensitively, the way the project's unique-name checks do. A same-named
  entity is linked and its gaps filled, not copied.
- Permissions are checked up front, before anything is created: `Edit` on each entity type the
  bundle adds (Goal, Actor, Story, UseCase, Scenario, GlossaryTerm), as well as `Annotation[Edit]`.
  Without one, the resolve is refused and nothing changes. The nested edit commands check again.
- The whole resolve runs in one transaction, so a failure part way leaves the project as it was.

### Filling gaps

On an existing entity with the same name, the copy only adds:

- a description or definition, when the existing one is blank;
- story and use case actors and goals it doesn't have;
- goal relations it doesn't have, when both goals are in the project;
- scenario steps whose text isn't already a step of the scenario (trimmed, case-insensitive),
  appended in the domain's order;
- the `constraint` tag.

It never overwrites a non-blank value, reorders or removes steps, or changes a use case's primary
actor.

### Provenance

- One external source per project and domain: `source_system` `requel-domain`, `external_id` the
  domain key, title the domain's name, content hash `v<version>`.
- Each entity the copy **creates** gets a `DERIVED_FROM` link with the fragment
  `<version>/<option ref>`. A linked existing entity gets no link, since it didn't come from the
  domain. #516 uses the fragment `<version>/base` for the base set.
- Provenance stays out of context packs, as #272 already ensures.

### Re-applying

- Resolving the same option again (the issue is reopened, or another issue offers it) finds every
  entity by name, fills nothing new, creates nothing and raises no follow-on question twice.

### Export and import

- `applyDomainOptionPosition` in `project.xsd` (key, version, option ref attributes), a case in
  `ProjectPositionAssembler`, and a round-trip test, so a project with open questions exports and
  re-imports.

### API and UI

- `PositionDto` reports the type, so the issue view shows the option positions with their text and
  a "Resolve" button, as it does for the other automatic positions. No new route.
- Gateway and MCP `ResolveIssue` and #507's bulk resolve work unchanged.

## Steps

1. domain-format: `id` on `<option>` in `domain.xsd` (and the website copy), the checker, the guide
   and the web-shop example.
2. V54 and `DomainOptionImpl.optionRef`; the loader stores the id or the path.
3. `ApplyDomainOptionPosition`, its `project.xsd` element, assembler case and `PositionTypes`
   entry.
4. `DomainQuestionRaiser`.
5. `DomainBundleCopier`: create, match, fill gaps, link, tag, provenance.
6. The resolver command, the version match and the up-front permission check; register it.
7. Fixture: give the fixture domain option ids and a follow-on question; add a no-id option for
   the path case.
8. Tests, then docs: the guide (option ids, what applying does), CLAUDE.md if a module line
   changes, the release plan row (8).

## Test plan

- `DomainFileCheckerTest`: an option id is accepted; a duplicate option id and an option id equal
  to an entity id are refused with their lines.
- `DomainOptionApplyIT` (requel-app, H2):
  - option A on a fresh project adds A's entities and raises A's follow-on; option B on another
    fresh project adds B's instead;
  - a same-named goal and use case are linked, not duplicated, and their gaps are filled (a blank
    description filled, a missing actor added, a missing step appended; a non-blank description
    kept);
  - constraint goals keep the `constraint` tag;
  - each created entity's provenance names `requel-domain`, the key and `<version>/<ref>`; a linked
    one has none;
  - resolving again, and resolving the follow-on, never duplicates entities or issues;
  - without `Goal[Edit]`, an option that adds goals is refused and nothing changes;
  - the domain reloaded at v2: an option matched by id applies; a path match with changed text is
    refused with the message;
  - each question issue has an Ignore position, and bulk ignore resolves it;
  - bulk "apply suggested fix" skips a two-option question as ambiguous.
- `ProjectXmlStreamingRoundTripIT` (or a sibling): a project with an open question round-trips.
- The UI is unchanged beyond a position type's label; the existing issue e2e covers resolving.

## Out of scope

- Raising a domain's first questions from the wizard or "Add domain" (#516).
- Ids on questions (a question is found through its options).
- Removing what an option added when the issue is reopened or another option is chosen.
- Updating entities copied from v1 when v2 loads.

## Risks

- **Filling gaps touches existing work.** It only adds, and the tests pin that non-blank values
  are kept.
- **Name matching across types.** A story and a goal may share a name; matching is within a type.
- **One transaction for many nested commands.** A large bundle runs analysis on each edit; the
  bundles are small, and analysis already runs after commit (`AnalysisInvokingCommandHandler`).
- **Option refs by path change when an author reorders options.** That is why ids exist and the
  path match also checks the text.

## Acceptance criteria → where

| AC | Where |
|---|---|
| Option A adds A's entities and raises A's follow-on; option B on a fresh project adds B's | `DomainOptionApplyIT` |
| A same-named entity is linked, not duplicated | `DomainOptionApplyIT` |
| Constraint goals keep the `constraint` tag | `DomainOptionApplyIT` |
| Each copied entity shows the domain and option as its source | `DomainOptionApplyIT` (provenance) |
| Resolving again, or resolving the follow-on, never duplicates | `DomainOptionApplyIT` |
| Without `Edit` on goals, an option that adds goals is refused | `DomainOptionApplyIT` |
