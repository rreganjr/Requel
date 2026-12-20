# #511 — Draft requirements from a rough idea with AI (propose, review, accept)

https://github.com/rreganjr/Requel/issues/511

Branch `511-draft-from-idea` from `release/2.2`, PR to `release/2.2`. Size 5.

## Summary

A user pastes a short, rough idea ("parents book a tutor and pay in the app"), or picks a `.txt` or
`.md` file. The project's AI provider proposes the goals, actors, stories, use cases and glossary
terms the idea implies. Each proposal quotes the idea's words it came from, or is marked
**inferred** with the assumption the model made. The user reviews the proposals on #503's review
screen and applies the accepted ones through `UpsertFromSource`. The idea can also be given when
creating a project, as an optional last step of the New project wizard.

Everything after the model call is #503's: the session and candidate tables, the review screen,
decisions, apply, refusals, retention, MCP and CLI. What is new is a definition kind that proposes
rather than extracts, a mode on the session, the inferred/assumption fields, and the wizard step.

## Review decisions (2026-12-05)

1. **A new `PROPOSE` definition kind**, not an `EXTRACT` variant. It has its own task type, output
   schema and bundled definition, so a project can override proposing and extracting separately.
   It reuses #503's assistant class, session and review.
2. **"New project from an idea" is an optional third step of the New project wizard.** On save
   the project is created, the draft starts, and the review page opens.
3. **No confidence level.** Each candidate has the idea's words it came from, or is inferred with
   the model's stated assumption. Model confidence is poorly calibrated and adds a field to review.

## What the tree already has (from #503)

- `import_sessions` / `import_candidates` (V49), `DocumentImportStore`, `DocumentImportService`
  (start, decide, apply each candidate in its own transaction, discard, reads, retention, stream).
- `DefinitionKind.EXTRACT`, task `REQUIREMENTS_EXTRACT`, `DocumentExtractionAssistant` (chunks,
  existing names, merge by fragment, excerpt check), `ImportCandidateApplicator`,
  `ImportSessionTargetLoader`, `AiDocumentImportExtraction` (availability, dispatch, run state).
- Commands `StartDocumentImport` (text or file), `DecideImportCandidates`, `ApplyDocumentImport`,
  `DiscardDocumentImport`; reads `listImportSessions` / `getImportSession` on every gateway and MCP;
  `requel import start|show|apply`.
- Angular import page and review page; `/api/projects/{name}/imports/availability`.
- The candidate's `excerptFound` flag already marks words that aren't in the document.

## Locked decisions

### Definition

- `DefinitionKind.PROPOSE`; task `AssistantDefinition.REQUIREMENTS_PROPOSE`; output schema
  `RequirementsProposeOutput` v1 (`ai/schemas/requirements-propose-output.v1.json`); scope
  `ImportSession`; context providers `import-document`, `import-existing-names` (as `EXTRACT`).
  The validator, store, registry and definitions UI learn it as they learned `EXTRACT`; it is not
  a project switch.
- Bundled `ai/definitions/propose-requirements.json`, key `ai-propose-requirements`, display name
  "Draft requirements from an idea". Same vocabulary (the five entity types). The instructions ask
  the model to propose what the idea implies, without padding: quote the idea's words in
  `sourceExcerpt` when a proposal comes from them, otherwise leave it empty and state the
  assumption; reuse existing names; prefer few, specific proposals over many generic ones.
- Schema: #503's candidate fields plus `assumption` (string or null). `sourceExcerpt` may be empty.

### Session mode

- V50 adds `import_sessions.mode varchar(16) NOT NULL DEFAULT 'EXTRACT'` and
  `import_candidates.assumption varchar(2000) NULL`. Existing sessions read as `EXTRACT`.
- Domain `ImportMode { EXTRACT, PROPOSE }` on `DocumentImportSession`; `CandidateSpec` and
  `DocumentImportCandidate` gain `assumption`. `DocumentImportTarget` carries the mode, and the
  registry's scope key resolves `ImportSession` for both task types.
- The mode picks the task type dispatched, the definition checked for availability, the run looked
  up for state, and the source system the apply links to: `document` for `EXTRACT`, `idea` for
  `PROPOSE`. The external id is the session's title in both, so re-drafting the same idea under
  the same title updates rather than duplicates.

### Assistant

- `DocumentExtractionAssistant` serves both kinds (executor factory routes `PROPOSE` to it too). It
  reads the reply as `RequirementsExtraction` or `RequirementsProposal` (a record with the extra
  `assumption`), so Spring AI's structured output matches each schema. Merging by fragment and the
  candidate map are shared; the map gains `assumption`.
- An idea is usually one chunk; the chunker still applies to a long one.

### Commands and reads

- `StartDocumentImportInput` gains optional `mode` (`EXTRACT` default, or `PROPOSE`). Its MCP
  description says what `PROPOSE` does. No new command: deciding, applying and discarding work the
  same on a drafted session.
- `ImportSessionDto` gains `mode`; `ImportCandidateDto` gains `assumption` and `inferred` (no
  excerpt). `excerptFound` keeps flagging an excerpt that isn't in the idea.
- `GET /api/projects/{name}/imports/availability?mode=PROPOSE` checks the `PROPOSE` definition.
- `GET /api/imports/availability?mode=PROPOSE` (no project): for the wizard, before the project
  exists. AI on, no project allowlist, the bundled `PROPOSE` definition enabled, and egress
  allowed by a new project's defaults. Authenticated users only.
- CLI: `requel import start --mode propose`. `requel import show` marks inferred candidates and
  prints the assumption.

### UI

- Import page: a "From a document / From an idea" switch above the form. In idea mode the text
  area is labelled "Your idea", the title defaults to the first line of the idea when left empty,
  and the button reads "Draft requirements". Availability follows the selected mode. The sessions
  list shows each session's mode.
- Review page: an inferred candidate shows an "Inferred" tag and "Assumes: <assumption>" in place
  of the quote. The heading says "Drafted from an idea" for a `PROPOSE` session.
- New project wizard: optional third step "Start from an idea": a text area and a note that the AI
  assistant drafts requirements for review. It shows the server-wide availability reason and is
  disabled when proposing isn't available. On save with an idea, after the project is created,
  start a `PROPOSE` session titled with the project's name and open its review page. If the start
  is refused, open the project's import page with the reason shown and the idea kept in the form.

## Steps

1. V50; `ImportMode`; session `mode`, candidate `assumption` through domain, entities, store.
2. `PROPOSE` kind across assistant-core (constants, validator, store, registry); schema and
   bundled definition; `RequirementsProposal`; assistant and factory routing; candidate map.
3. Service: `mode` on start, availability and run state by mode, source system by mode, DTO fields;
   `ImportCandidateApplicator` stores the assumption; `AiDocumentImportExtraction` by mode; the
   server-wide availability endpoint; dev fixture gains `mode=PROPOSE`.
4. CLI `--mode`, `show` output.
5. Angular: model fields, service `mode`, import page switch, review page inferred display,
   wizard step, definitions page label "Drafting from an idea".
6. Tests, docs, verify.

## Test plan

- `DraftFromIdeaIT` (fake CLI provider, as `DocumentImportIT`): a one-paragraph idea yields
  candidates of several types, one quoting the idea and one inferred with its assumption; the
  prompt carries the existing names and `REQUIREMENTS_PROPOSE`; a candidate named like an existing
  goal is matched to it; accepting a subset creates only those, linked to source system `idea`;
  rejecting all creates nothing; decisions survive a reload; remote egress off refuses before any
  call; a user without Edit on goals gets goal candidates refused; `mode` on an `EXTRACT` session
  is unchanged (#503 regressions stay in `DocumentImportIT`).
- The server-wide availability endpoint: AI off, definition disabled, allowlist set.
- Unit: the assistant reads a proposal (assumption kept, empty excerpt is inferred); the validator
  accepts the bundled definition; MCP read stub; CLI `--mode`.
- Angular specs: import page mode switch; review page inferred tag and assumption; wizard step
  (starts the draft after create, opens the review; refusal goes to the import page).
- e2e `draft-from-idea-511.e2e.ts` with AI off: the wizard's idea step says AI is off; a dev-fixture
  `PROPOSE` session shows inferred candidates and applies.

## Out of scope

- Approval workflow (#501).
- Clarifying-question rounds before drafting.
- `.docx`/PDF ideas (#563 brings the readers to both modes).
- Confidence levels.

## Risks

- **Over-eager proposals.** A model asked to "propose what the idea implies" tends to produce a
  long generic list. The instructions ask for few, specific proposals and an assumption for every
  inferred one; review is the backstop.
- **Wizard step without a project.** The server-wide availability can't see a project's own
  settings. A new project has the default settings, so the check matches; a refusal after creation
  still lands on the import page with the reason.

## Acceptance criteria → where

| AC | Where |
|---|---|
| One-paragraph idea → candidates of 2+ types, each quoting the idea or inferred with an assumption | `DraftFromIdeaIT`; review page spec |
| No repeated existing names; a match is shown as an update | prompt carries existing names (IT checks the prompt); match by name (IT) |
| Accepting a subset creates only those, with provenance to the session's source; rejecting all creates nothing | `DraftFromIdeaIT` (source system `idea`) |
| Reload keeps decisions | `DraftFromIdeaIT`; e2e |
| New project from an idea creates the project and opens the review | wizard spec; e2e (AI off path) |
| Remote egress off refuses before any call | `DraftFromIdeaIT` |
| No Edit on goals → goal candidates not applied | `DraftFromIdeaIT` |
