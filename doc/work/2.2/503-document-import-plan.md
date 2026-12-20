# #503 — Import requirements from a document (text and Markdown)

https://github.com/rreganjr/Requel/issues/503

Branch `503-document-import` from `release/2.2`, PR to `release/2.2`. Size 8 (13 before the
review split).

## Summary

A user starts an import on a project by uploading or pasting a text or Markdown document. The
project's AI provider extracts candidate requirements from it: goals, stories, actors, use
cases with their steps, and glossary terms. The user reviews the candidates, accepting, editing
or rejecting each one, and applies the accepted ones. They land through `UpsertFromSource`, so
every entity is linked to the document, and re-importing a revised document updates instead of
duplicating.

## Review decisions (2026-12-04)

Recorded on the issue:

1. **Split by format.** This ticket ships plain text and Markdown end to end. `.docx` and PDF,
   with POI, PDFBox, the zip-bomb limits and the scanned-PDF refusal, are #563.
2. **Use-case steps.** `UpsertFromSource` with `EditUseCase` carries the primary scenario's
   steps, and links that scenario to the same source (#509's findings, gap 3, in part).
3. **Extraction runs asynchronously** on the assistant run worker. Progress goes over the
   existing event stream.
4. **Gateway, MCP and CLI start a session from pasted text.** Files upload through REST and the
   UI. Reading candidates, deciding and applying work on every surface.

## What the tree already has

- **Assistant definitions**
  - Kinds are `REVIEW`, `POLICY` and `CORPUS` (`DefinitionKind`).
  - Bundled definitions live in `assistant-ai/src/main/resources/ai/definitions/`, and their
    output schemas in `ai/schemas/`.
  - The validator, the seeder and project overrides (#264) work on all kinds.
- **The run worker** (`AssistantRunWorker`, #247/#363/#495)
  - Analyzes in one transaction, calls the model with no transaction open
    (`StagedAssistant`), then applies in a second transaction behind the project lock, with
    retries.
  - Runs are recorded in `assistant_runs`, with target type and id, task type and status.
  - Targets load through `AssistantTargetLoader`.
- **`DataHandlingGuard.requireAllowed`** enforces #262's egress and redaction settings per
  request.
- **`UpsertFromSource`** (#272/#273) records sources and links, detects changes and conflicts,
  and handles `AMBIGUOUS`.
  - `EditUseCaseCommandImpl` already creates the primary scenario with step commands
    (`setStepCommands`), but `EditUseCaseInput` doesn't expose steps, so neither the API nor
    `UpsertFromSource` can send them.
- **The event stream:** `StreamEventPublisher.publishTargetUpdate(type, id, payload)`, with
  access checked per target type (`StreamTargetAccess`).
- **The next Flyway migration is V49.**
- **The e2e server runs with AI off** (`requel.ai.enabled=false`), so e2e can't exercise
  extraction against a provider.

## Locked decisions

1. **Model** (V49):
   - `import_sessions`:
     - `id`, `project_id` (FK, cascade on project delete);
     - `source_title`, `file_name`, `media_type` (`text/plain` or `text/markdown`), `text`
       (LONGTEXT);
     - `status`: `EXTRACTING`, `READY`, `FAILED`, `APPLIED`, `DISCARDED`;
     - `run_id`, `error_summary`, `created_by`, `created_at`, `updated_at`.
   - `import_candidates`:
     - `id`, `session_id` (FK, cascade);
     - `entity_type` (`Goal`, `Story`, `Actor`, `UseCase`, `GlossaryTerm`);
     - `payload_json`, `edited_payload_json`;
     - `fragment`, `fragment_text`;
     - `matched_entity_id`;
     - `decision`: `PENDING`, `ACCEPTED`, `REJECTED`;
     - `apply_status`, `applied_entity_id`.
   - Sessions are deleted once applied or discarded, and abandoned ones after
     `requel.import.retention-days` (default 14), by a daily job.
2. **The `EXTRACT` definition**
   - Kind `EXTRACT` (new), task type `REQUIREMENTS_EXTRACT`.
   - Bundled as `ai/definitions/extract-requirements.json`. Its output schema is
     `RequirementsExtractOutput` v1 (`ai/schemas/requirements-extract-output.v1.json`).
   - The validator learns the kind. Projects can override the definition like any other.
   - `EXTRACT` definitions never run in entity reviews: the registry only offers them for an
     import-session target.
3. **What a candidate holds** (the output schema)
   - `type`, `name`, `text`;
   - a type's own fields: a story's `storyType` and `primaryActor`; a use case's
     `primaryActor` and `steps` (`actorRole`, `name`), plus `actors`;
   - `goals`: names of goals it serves;
   - `sourceExcerpt`: the document's words it came from, which become `fragment_text`.

   The fragment is `<type>:<normalized name>`, so a re-import of a reworded requirement with the
   same name matches it. The prompt gets the names the project already has, so the model reuses
   them instead of proposing near-duplicates.
4. **The run**
   - **Start** (`StartDocumentImport`):
     - creates the session with the text, refusing it if it is empty, over the size limit or
       the wrong type;
     - checks that AI is on and that the project's data-handling settings allow the provider,
       refusing before any call;
     - queues an assistant run with the session as target. The run's request records the
       session id.
   - **Target loading:** `ImportSessionTargetLoader` loads the target.
   - **Analyze:** `DocumentExtractionAssistant`, a `StagedAssistant` in `assistant-ai`, splits
     the text at Markdown headings when it exceeds `requel.import.max-chunk-chars`, one stage
     per chunk.
   - **Apply:** in the worker's apply phase, an `ImportCandidateApplicator` writes the
     candidates, merged by fragment, then:
     - matches each to an existing entity by name and type (`matched_entity_id`);
     - sets the session `READY`, or `FAILED` with the error.
   - **Progress:** each status change publishes a stream update for target type
     `ImportSession`. Access is the session project's read permission.
5. **Apply** (`ApplyDocumentImport`)
   - Runs every `ACCEPTED` candidate through `UpsertFromSource`, using its edited payload if
     there is one.
   - The source is system `document`, externalId = the session's source title, locatorType
     `PATH`, locator = the file name (or the title, for pasted text).
   - Order: actors, glossary terms, goals, stories, then use cases. Goal links are added after
     the entities exist (`AddGoalToGoalContainer`).
   - Each candidate's outcome (`CREATED`, `UPDATED`, `UNCHANGED`, `CONFLICT`, `AMBIGUOUS`,
     refused) is stored on it.
   - Authorization is per candidate: the user's `Edit` on that entity type. A refused
     candidate is reported and the rest still apply.
   - The session is then `APPLIED` and deleted, unless a candidate is left `CONFLICT` or
     `AMBIGUOUS`. Then it stays for the user to resolve.
6. **The `UpsertFromSource` change** (decision 2)
   - `EditUseCaseInput` gains an optional `steps` list (the `EditStepInput` shape scenarios
     use), passed to `setStepCommands` on create and applied to the primary scenario on update.
   - `UpsertFromSource` with `EditUseCase` links the primary scenario to the same source with
     fragment `<use case fragment>#primary`, so its steps are change-detected too.
7. **Surfaces**
   - **Commands** (gateway-allowed, typed MCP tools from the catalog):
     - `StartDocumentImport` (`projectName`, `sourceTitle`, `text`, `mediaType`);
     - `DecideImportCandidate` (`candidateId`, `decision`, optional `editedPayload`);
     - `ApplyDocumentImport` and `DiscardDocumentImport` (`sessionId`).
   - **REST upload:** `POST /api/projects/{name}/imports` (multipart file + title). It is a thin
     wrapper over the same start command, and the only path that takes a file.
   - **Reads** on `QueryGateway`: `getImportSessions(project)`, and `getImportSession(id)`
     with its candidates and matched entities. Both are also MCP read tools.
   - **CLI:** `requel import start --project P --file f.md --title T [--wait]` and
     `requel import apply --session ID [--accept-all]`.
   - **UI**
     - **Import requirements**, from the project's sidebar:
       - upload or paste, with a title;
       - a list of open sessions, to resume one.
     - **The review screen**
       - Candidates are grouped by type. Each can be accepted, edited then accepted, or
         rejected, and has bulk accept and reject.
       - A matched candidate shows as an update, with a diff against the entity.
       - Apply and Discard act on the whole session.
     - It fills in when the run finishes, through the stream.
8. **Limits**
   - `requel.import.max-upload-bytes` (default 10 MB).
   - `requel.import.max-text-chars` (default 200,000): text over the cap is refused, not
     truncated.
   - `requel.import.max-chunk-chars` (default 24,000).
   - Media types: `text/plain` and `text/markdown`, by extension or declared type. #563 adds
     the rest.
9. **Testing extraction without a provider.** Extraction is covered by ITs with a stub
   `AiAnalysisClient`. The e2e covers start → review → apply through a dev-profile fixture,
   `POST /api/dev/import-fixture`, which creates a `READY` session with canned candidates (the
   pattern of `/api/dev/reset-admin`). The e2e also checks that with AI off the import page
   says so and refuses to start.

## Steps

1. **V49 and persistence:** the `import_sessions` and `import_candidates` entities and their
   store (`project-jpa`), cascade on project delete, and the retention job.
2. **`EditUseCaseInput.steps`,** and the `UpsertFromSource` primary-scenario link, with tests
   for create, update and re-run `UNCHANGED`.
3. **`DefinitionKind.EXTRACT`:**
   - validator and registry exclusion;
   - the bundled definition and output schema;
   - `DocumentExtractionAssistant` (chunking, prompt with the project's names, mapping to
     candidates);
   - `ImportSessionTargetLoader` and `ImportCandidateApplicator`.
4. **Commands and reads:**
   - `Start`, `Decide`, `Apply` and `Discard` in the gateway catalog and policy;
   - REST upload;
   - the `QueryGateway` reads (in-process and REST), MCP tools and CLI commands;
   - stream access for `ImportSession`.
5. **Angular:** the service, the import page and the review screen, the sidebar entry, and
   unit specs.
6. **The dev fixture endpoint and the e2e** (`document-import-503.e2e.ts`).
7. **Docs:**
   - `doc/guides/` (a short import guide, and the definition kind in the assistant docs);
   - `INSTALL.md` (the properties);
   - `website/guide/integrations.html` (the new MCP tools).
8. **The release plan's #503 entry:** a dated note recording the split to 8 + #563.

## Test plan

- **Unit**
  - Chunking (heading splits, the oversized single section).
  - Fragment normalization.
  - Candidate mapping from the schema, including malformed output → `FAILED` with a summary.
  - Name matching.
  - The decide state machine.
  - Angular specs for the service, the import page and the review screen.
- **IT** (`DocumentImportIT`, H2, stub AI client)
  - The Markdown fixture (two goals, an actor, a use case with steps) yields those candidates.
    Accepting all creates them with source links, and the use case has its steps.
  - A rejected candidate creates nothing. Decisions survive a reload (read after commit).
  - A candidate matching an existing goal applies as `UPDATED`. If that goal was edited in
    Requel, it raises #272's conflict issue instead.
  - A user without `Edit` on goals: goal candidates are refused, the others apply.
  - Remote egress off and a remote provider: start is refused and no provider call is made.
  - A re-import with one goal reworded: that goal is `UPDATED`, the rest `UNCHANGED`.
  - Over-size upload and over-length text are refused; deleting the project removes its
    sessions.
  - The MCP tools are listed, and an over-MCP start → read → decide → apply works.
- **e2e:** the fixture session's review page loads; edit one candidate, reject one, apply,
  and the entities exist. With AI off, the import page says so.
- `mvn clean verify`, the Angular unit suite, typecheck, a dev build, and e2e in CI.

## Out of scope

- `.docx` and PDF (#563).
- OCR, other formats, import from a URL or a connected system.
- Extracting from code: #509's prompt covers that, through an external agent.
- Drafting from a rough idea (#511, which reuses this machinery).

## Risks

- **Model output quality.** Wrong types or invented requirements are the reason for the
  review step. The prompt asks for each candidate's source excerpt, and a candidate whose
  excerpt isn't in the text is flagged on the review screen (#260's evidence check).
- **Long documents.** Chunking can split a use case across sections. Candidates are merged by
  fragment, and the review screen shows duplicates side by side.
- **Size.** This is the biggest change in the release. If the build runs past 8, the UI's diff
  view is the part to defer: the update is still shown, just without the diff.

## Acceptance criteria → where

| AC (text and Markdown) | Where |
| --- | --- |
| The Markdown fixture yields two goals, one actor and one use case as candidates; accepting all creates them with source links | `DocumentImportIT` |
| A name match is shown as an update; accepting it updates the entity or raises #272's conflict | `DocumentImportIT`, e2e |
| Rejected candidates create nothing; a reload keeps every decision | `DocumentImportIT`, e2e |
| Remote egress off and a remote provider: refused before any call | `DocumentImportIT` |
| No `Edit` on goals: goal candidates can't be applied | `DocumentImportIT` |
| A re-import with one goal reworded updates it and leaves the rest | `DocumentImportIT` |
| An oversized file is refused | `DocumentImportIT` |
| The `.docx`, PDF, scanned-PDF and zip-bomb ACs | #563 |
