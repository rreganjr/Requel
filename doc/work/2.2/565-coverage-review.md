# #565 2.2 test coverage review

https://github.com/rreganjr/Requel/issues/565 · Plan: `565-coverage-plan.md`

## Summary

- **Starting point.** Four of the 48 PRs merged into `release/2.2` landed below Codecov's patch
  target:
  - #564 (#503, document import): 64.4%;
  - #566 (#511, drafting from an idea): 67.7%;
  - #571 (#515, domain option bundles): 64.9%;
  - #593 (#578, EARS report and acceptance criteria): 70.9%.

  At `release/2.2` 79daaa09 the project was at 76.65%, and 90 of the 392 main files 2.2 touched
  were below that.
- **The #503 files.** Each file the ticket names is now above the project target, most well above.
- **Top risks.** These now have tests:
  - who may subscribe to the event stream and read a project;
  - the lock-retry handler's retry, give-up and key-clash paths;
  - the OAuth clients seeded at startup;
  - the SystemAdmin definition reads;
  - #571's bundle copier links;
  - the CLI's read path end to end, from client to gateway.
- **Overall.** Project coverage, measured locally the way Codecov measures it, is **80.00%** (up
  from 76.65%). The local run has no MySQL ITs, which CI adds, so CI should read about half a point
  higher.
  - The first pass, on the files above, reached 77.73%.
  - The floor was then set at 80%. The second pass reached it: sweeps over every project read and
    every command, tests for behaviour no test ran, and unused code removed. See
    [Raising the project to 80%](#raising-the-project-to-80).
  - `codecov.yml` now holds the floor: an 80% target for the project and for each PR's patch.
- **Bugs.** Found by the second pass's tests, and fixed here:
  - `ExportProject`, `GenerateReport`, `ReplaceGlossaryTerm` and
    `RemoveAnnotationFromAnnotatable`, sent with nothing to act on, failed with a
    NullPointerException and a 500. They now answer 404 like every other command.
  - `UserSetImpl.addAll` and `removeAll` stopped after the first user they changed
    (`rval || add(u)` short-circuits).
  - `NLPTextImpl.setDictionaryWordSenseRelationInfo` assigned the field to itself, so the word
    sense disambiguator's relation info was never kept. `hasLexicalErrors` read only the first
    word of a sentence.
  - `DiscardDocumentImport` had never been run by a test, and now is.
- **Found, not changed:**
  - `CopyStory` copies a story's goals, actors and terms but not its scenarios, its acceptance
    criteria since #578. Whether a copy should carry them is a product decision.
  - `DateUtils.standardDateAndTime` is one `SimpleDateFormat` shared by every thread, and
    `DateAdapter` formats and parses with it unsynchronized. Two callers already lock or clone it.
  - `DateUtils.parseDateOrDefault` tries the date-only format first, which accepts a date-time
    and drops its time. Two callers work around it by parsing the date-time first.
  - `ScenarioImpl.containsStep` is not called anywhere.
- **Frontend.** Every page and flow 2.2 added has a Playwright spec, except answering a domain
  question (#515), which now has `domain-answer-515.e2e.ts`.

## How it was measured

- **Before:**
  - Codecov's report for `release/2.2` at 79daaa09 (backend; the frontend isn't uploaded);
  - each PR's patch figure from Codecov's pull API.
- **After:** the JaCoCo aggregate (`modules/coverage-report`), built locally from every module's
  unit tests and all of `requel-app`'s H2 integration tests (838).
  - This is the report CI uploads, and on #587 it matched Codecov's figure exactly.
  - The MySQL Testcontainers ITs need Docker, so they aren't in the local run. A file they cover
    reads a little low here.
- **"2.2 lines":** how much of what 2.2 changed in a file was covered at the start. It is the
  file's `git diff origin/master...79daaa09` lines, read against Codecov's line report.
- **Below target** means under the project's 76.65%.

## The 2.2 pull requests

"No Java": the PR changed only the Angular app, docs or the build.

| PR | Issue | Title | Patch | Hits / misses / partials |
|---|---|---|---|---|
| #522 | #449 | Secure the Actuator endpoints, add a fallback security chain, report the server version to MCP and the CLI | 94.7% | 54 / 1 / 2 |
| #523 | #450 | Event stream: reconnect only to your own session, clean up replaced emitters, check subscription access | 85.2% | 92 / 11 / 5 |
| #524 | #495 | Retry an assistant run's apply phase when it loses a race | 89.7% | 35 / 3 / 1 |
| #530 | #519 | UI review — walkthrough, theme colours, data tables, accessibility fixes | no Java | - |
| #531 | #529 | Emerald and amber accents take their light primary from the 700 stop | no Java | - |
| #532 | #526 | Register ReportGenerator as an annotatable type | 100.0% | 1 / 0 / 0 |
| #533 | #528 | Admin pages on the shared list frame: card and full-width tables | no Java | - |
| #534 | #527 | Definition editor field rows, readable finding types, no narrow overflow | no Java | - |
| #535 | #468 | A step's actor as a role, rendered per use case | 83.7% | 492 / 45 / 51 |
| #536 | #504 | Project search with snippets, type filter and paging | 80.3% | 139 / 18 / 16 |
| #537 | #505 | Steps list page with usage, open issues and who does each step | 92.3% | 24 / 0 / 2 |
| #538 | #506 | Glossary terms used chips under each editor's text | no Java | - |
| #539 | #497 | Traceability page with the goal matrix and gaps | 93.5% | 145 / 5 / 5 |
| #540 | #507 | Bulk actions on Open Issues | 80.5% | 103 / 15 / 10 |
| #541 | #525 | Shared entity editor shell with a not-found state | no Java | - |
| #543 | #501 | Review and approval status for requirements | 85.6% | 333 / 30 / 26 |
| #544 | #500 | Project baselines: snapshots, diff, restore as a new project | 83.5% | 656 / 70 / 60 |
| #545 | #542 | Stable requirement keys | 82.7% | 287 / 45 / 15 |
| #546 | #496 | Export use cases as Gherkin features, with report parameters and a report-run read | 76.1% | 169 / 28 / 25 |
| #547 | #512 | Export a project as ReqIF 1.2 for DOORS, Polarion and codebeamer | 88.9% | 8 / 0 / 1 |
| #549 | #512 | Show ReqIF enumeration values in ReqIFSharp-based readers | no Java | - |
| #553 | #508 | MCP prompts and resources: review, ingest and ticket workflows; project content and reports | 89.1% | 131 / 8 / 8 |
| #554 | #509 | Reverse-engineer a feature's code into Requel (MCP prompt and trial) | 100.0% | 12 / 0 / 0 |
| #558 | - | Merge master (v2.1.1) into release/2.2 | 100.0% | 3 / 0 / 0 |
| #560 | #559 | Pages - upload and deploy in separate jobs | no Java | - |
| #564 | #503 | Import requirements from a text or Markdown document | 64.4% **below target** | 917 / 342 / 165 |
| #566 | #511 | Draft requirements from a rough idea | 67.7% **below target** | 113 / 35 / 19 |
| #567 | #563 | Import requirements from .docx and PDF | 81.5% | 194 / 19 / 25 |
| #568 | #370 | Organization-level assistant definitions | 80.6% | 286 / 30 / 39 |
| #569 | #514 | Domain type, file format and loader, browse-only view | 84.4% | 732 / 83 / 52 |
| #570 | #517 | Domain file format guide and validation | 84.1% | 143 / 8 / 19 |
| #571 | #515 | Domain option position that applies its bundle | 64.9% **below target** | 403 / 163 / 55 |
| #572 | #516 | Wizard domain checkboxes, Add domain, domain export and hiding | 84.0% | 257 / 30 / 19 |
| #573 | #518 | Bundled starter domain Web application | 86.7% | 13 / 1 / 1 |
| #589 | #575 | UML diagrams from use cases (generator, REST, MCP, CLI) | 82.8% | 285 / 33 / 26 |
| #590 | #576 | Show UML diagrams in the app with Mermaid | no Java | - |
| #591 | #577 | Goal graph diagram | 88.7% | 149 / 13 / 6 |
| #592 | #581 | Web Application domain v2 with step roles | 82.2% | 129 / 17 / 11 |
| #593 | #578 | Requirements (EARS) report generator and a story's acceptance criteria | 70.9% **below target** | 100 / 34 / 7 |
| #594 | #579 | AGENTS (agent context) report generator | 100.0% | 1 / 0 / 0 |
| #595 | #580 | lean project model read for agents, and unknown MCP arguments refused by name | 86.1% | 186 / 9 / 21 |
| #596 | #582 | Solution elements: systems, containers, components and modules | 83.5% | 465 / 44 / 48 |
| #597 | #583 | Relationships between actors and solution elements | 79.3% | 499 / 74 / 56 |
| #598 | #584 | Edit solution elements and relationships in the app | 77.8% | 7 / 2 / 0 |
| #599 | #585 | C4 views in the app and Structurizr DSL export | 84.9% | 230 / 22 / 19 |
| #600 | #586 | Solution elements in traceability | 81.3% | 87 / 12 / 8 |
| #601 | #587 | Propose a C4 model from the requirements with AI | 86.1% | 426 / 19 / 50 |
| #602 | #588 | design and tasks report generators | 100.0% | 2 / 0 / 0 |

## Tested here

Before is Codecov at 79daaa09; after is the local aggregate.

### The #503 files the ticket names

| File | Before | After | What the tests cover |
|---|---|---|---|
| `DocumentImportQueryController` | 36.7% | 100% | `DocumentImportIT`: list, read and availability for a member; 403 for a stranger; 404 for a missing project or session; 400 for an unknown mode |
| `SpringAiAnalysisClient` | 43.7% | 88.5% | `SpringAiAnalysisClientTest`, with a stubbed `ChatClient`: `analyze` and `analyzeAs` map the reply, usage and finish reason; an empty reply and a provider failure; the remote-provider refusal; the client built once on first use |
| `ImportCommand` (CLI) | 54.0% | 92.0% | `ImportCommandTest`: usage, a missing or unreadable file, titles, JSON output, the review hint, a failed extraction, the wait's timeout and interruption, gateway errors and their exit codes, `show` warnings and matches, `apply` outcomes and refusals |
| `ProjectStreamTargetAccess` | 54.0% | 98.4% | `ProjectStreamTargetAccessTest`: broadcasts, an entity for a member and a stranger, malformed keys and unknown types refused without a lookup, import sessions, the request's EntityManager unbound and bound back |
| `DevImportFixtureController` | 61.2% | 94.2% | `DocumentImportIT`: the EXTRACT and PROPOSE fixtures review and apply like real sessions; an unknown project is 404 |
| `JpaDocumentImportStore` | 66.7% | 94.4% | `DocumentImportIT`: missing ids are ignored, long messages are cut, retention deletes by age |
| `DocumentImportService` | 73.7% | 78.1% | `DocumentImportIT`: a bad decision value, a foreign candidate, one edit for many, a nameless edit, a session still extracting or in another project; discard; retention; a use case's actors linked, a missing one named |
| `DocumentExtractionAssistant` | 76.4% | 83.5% | `DocumentExtractionAssistantTest`: another task, AI off, a wrong target, a provider failure, redaction recorded (and a failure to record ignored) |
| `DocumentImportCommandRegistrar` | 81.1% | 90.6% | Above target already; discard now runs |

Also raised by the same tests:
- `ImportCandidateApplicator`: 71.8% to 84.6% (a result with no candidates fails the session);
- `ImportAvailabilityController`: 50% to 100% (the server-wide read);
- `DiscardDocumentImportInput`: 0% to 100%.

### Top risks

| File | Before | After | Why it ranks | What the tests cover |
|---|---|---|---|---|
| `RetryOnLockFailuresCommandHandler` | 51.7% | 92.2% | What saves a run under contention; it only runs on lock failures | Each retried failure succeeds on a later attempt and gives up after three: lock acquisition, Spring lock, JPA and Spring optimistic locks, a stale object, a key clash from the repository or at commit. Validation, other entity problems, other constraints and anything else are not retried. A stale entity is reloaded into the command |
| `AuthorizationServerConfig` | 70.0% | 92.1% | Who can get a token without registering | `OAuthClientSeedingTest`: nothing is seeded by default; the dev and CLI clients are seeded once when switched on; the registrar needs DCR on and a secret, and keeps only its hash; loopback redirect URIs |
| `ProjectReadAccess` | 60.9% | 100% | Who may read a project, for every read controller and the event stream | `ProjectReadAccessTest`: a user stakeholder and a SystemAdmin read; a matching non-user stakeholder doesn't; an entity's, a goal relation's and a tagged entity's project |
| `OrganizationDefinitionsController` | 41.7% | 83.3% | SystemAdmin-only reads | `OrganizationDefinitionsApiIT`: one definition with its bundled baseline, an organization's own (no baseline), a missing key and organization |
| `DomainBundleCopier` (#571) | 66.5% | 78.1% | Writes into a user's project | `DomainOptionApplyIT` with its own domain: goal relations both ways, an actor's goals, a story's actors, goals and scenarios, a use case's goals, actors and stories, a same-named use case filled; applying again adds no second link |
| `RestQueryGateway` (CLI) | 35.4% | 96.9% | The CLI's reads | `RestQueryGatewayTest`: every read calls the URL the server maps it to, optional parameters given and left out |
| `GatewayQueryController` | 47.5% | 97.5% | The server end of the same reads | `GatewayReadRoundTripTest`: each read goes from the CLI's client over MockMvc through the controller and reaches the gateway with the same arguments |
| `InProcessQueryGateway` | 57.0% | 79.0% | What the CLI and MCP reads run on | `ProjectContentIT`: the neighbors read for goals both ways, stories, actors, use cases, scenarios and terms; a report run's 404 and 403 |

### The other below-target PRs

- **#593 (#578):** removing a scenario from another project's story is refused
  (`StoryScenariosIT`): `RemoveScenarioFromStoryCommandImpl` goes from 68.2% to 86.4%. The rest of
  its lines are in the DTOs and `QueryGateway` defaults below, and in `DomainBundleCopier` above.
- **#566 (#511):** its lines are in the #503 files above.

## Raising the project to 80%

The second pass. Before is the first pass's local aggregate (77.73%); after is the local aggregate
at 80.00%.

### Sweeps

Each sweep reads its list from the running app, so a new endpoint or command is swept without
being added to a test.

- **`ProjectReadSweepIT`:** every GET under `/api/projects/{name}`, from Spring's own mapping table:
  - someone who is not on the project gets nothing (403 or 404, never a 2xx or a 5xx);
  - a project that doesn't exist is 404 everywhere;
  - an entity id that names nothing never fails with a 5xx.
- **`CommandSweepIT`:** every registered command, with an input built from its own record type
  and ids that name nothing:
  - none fails with a 5xx. Four did (the bugs above);
  - a project command from someone not on the project is refused.

  Left out: `DeleteProject`, `ImportProject` (it needs a file) and the three that act on the whole
  install (`EditUser` and the install dictionary's add and delete).

| File | Before | After |
|---|---|---|
| `ProjectQueryController` | 79.8% | 93.0% |
| `ProjectCommandRegistrar` | 74.6% | 88.2% |

### Behaviour no test ran

| File | Before | After | What the tests cover |
|---|---|---|---|
| `ResolveIssueWithRewriteNamePositionCommandImpl` (#459) | 0% | 82.1% | `RewriteNamePositionIT`: choosing the rewrite renames the goal and resolves the issue; with no entity named, every entity the issue is on is renamed; refused once the name has changed |
| `CommandBackedAssistantResultApplicator` | 74.8% | 85.4% | Deleting an issue, position or argument drops its finding; a removal detaches the annotation; a rewrite position, its argument and the resolve apply in one result; a resolve without its position is skipped |
| `OAuth2ConsentController` | 10.0% | 92.0% | `OAuth2ConsentControllerTest`: each scope but openid is asked for; one already granted is listed, not asked again; an unknown client is named by its id; names, state and the CSRF token are escaped |
| `DevAdminResetController`, `DevProjectResetController` | 0% | 96.0%, 93.3% | `DevResetControllersTest`: what the Playwright global setup's resets put back; a missing user is 404, a failure 500 |
| Copying, linking and deleting over the API | | | `ProjectCommandApiIT`: a story's goals, actors and scenarios linked and unlinked; `CopyStory`, `CopyActor`, `CopyUseCase` and `CopyGoal` (with its relations); a use case's scenarios added, made primary and removed; `DeleteStory`, `DeleteActor`, `DeleteUseCase`, `DeleteGlossaryTerm` |
| `ReplaceGlossaryTermCommandImpl` | 55.6% | 95.9% | `GlossaryTermCommandTest`: a story and an actor are rewritten to a canonical term named on the command |
| `UserSetImpl` | 29.2% | 95.4% | `UserCollectionImplTest`: `addAll`, `removeAll`, `retainAll`, `clear`, a taken name refused (two of these found the bug above) |
| `NLPTextImpl` | 63.2% | 66.5% | `NLPTextImplTest`: ancestors, appending text, governor and dependent relations by type, lexical errors, equality. Locally its IT lines don't count: the class changed after the ITs ran, so CI reads it higher |
| `ResourceBundleHelper` | 54.3% | 89.1% | `ResourceBundleHelperTest`: numbers, flags and text read from their text; the default for a missing or bad value; a locale; a missing bundle |
| `GoalRelationImpl`, `TagImpl`, `OrganizationImpl`, `JpaUserRolePermission`, `AbstractUserRole` | 42.5% to 68.6% | 78.9% to 100% | `GoalRelationImplTest`, `TagImplTest`, `UserIdentityEqualityTest`: the same one when they share an id, or else their name (and, for a relation, its ends and type) |

### Unused code removed

Each was checked to have no caller, registration or reflective use:

- **`DatabaseCreationListener`, `DocumentationInitializationListener` and `Untar`:** servlet
  listeners from the 2009 Tomcat deployment. Spring Boot never registers them, and `Untar` was used
  only by the documentation listener.
- **`DatabaseInitializationListener`:** its `@WebListener` needs `@ServletComponentScan`, which the
  app doesn't have. `DatabaseInitializationRunner` replaced it.
- **`LoginCommand`, `LoginCommandImpl` and `UserCommandFactory.newLoginCommand`:** nothing called
  them. Logins go through Spring Security.
- **`DateUtils`:** every helper but `parseDate` and `parseDateOrDefault`, and the format
  constants only those helpers used.

## Left on purpose

These files stay below target. Each is in one group, with the reason.

**What 2.2 changed is covered; the file's older code isn't.**
- 2.2 lines at 92% to 100%: `ActorAssembler`, `AssistantDefinition`,
  `CopyScenarioStepCommandImpl`, `ScenarioImpl`, `StoryAssembler`, `TagImportHandlerImpl`.
- 2.2 changed no executable line in `OutputSchemas`, `ProvenanceEntityTypes`, `RequelCli` or
  `StakeholderPermissionImpl`.
- `ScenarioImpl.containsStep` is not called anywhere.

**Records, DTOs and interfaces.** They hold constructors kept for callers of an older shape, and
interface defaults that throw "not supported" for a gateway that lacks a read. Nothing calls them
with these shapes now, and a wrong call fails at once.
- DTOs: `ActorDto`, `ActorContentDto`, `GlossaryTermContentDto`, `ReportGeneratorDto`,
  `ScenarioContentDto`, `StepContentDto`, `StepDetailDto`, `StepDto`, `StepSummaryDto`,
  `StoryContentDto`, `UseCaseContentDto`, `ScenarioDto`, `StoryDto`, `UseCaseDto`, `ProjectDto`,
  `ProjectContentDto`, `BaselineDtos`, `TraceGapDto`.
- Interfaces and holders: `AiAnalysisClient`, `Reviewable`, `QueryGateway`, `DocumentImportStore`,
  `SolutionElement`, `DocumentImportTarget`, `DomainBundleMember`, `ReviewImportState`.

**Scheduling wiring:** `BaselineSchedulingConfig`, `DocumentImportRetentionConfig`. The scheduled
methods only call work that is tested directly: `deleteAbandoned` here, `runDaily` in
`BaselineDailyIT`.

**Refusal branches of assistant fix positions.** These run when the step, actor or scenario a
position names was edited or deleted after the issue was raised. The resolve then fails with the
reason, and the issue stays open.
- `ResolveIssueWithSetStepActorPositionCommandImpl`
- `EditAddActorToUseCasePositionCommandImpl`
- `ResolveIssueWithAddActorToUseCasePositionCommandImpl`
- `ResolveIssueWithUseDomainStepsPositionCommandImpl`

**CLI output branches.** These are text and JSON variants and error printing for reads already
tested end to end:
- `AbstractQueryCommand`, `ReportCommand`, `DiagramCommand`, `DomainsCommand`, `DomainCommand`,
  `BaselineDiffCommand`.

**Import edge paths.** A reference the file doesn't resolve fails the import with an
`ImportException` naming it:
- `ReviewImports`, `SolutionElementAssembler`, `RelationshipAssembler`,
  `ImportSessionTargetLoader`.

**Baseline error paths.** A missing or foreign baseline is refused by name:
- `AbstractBaselineCommand`, `JpaBaselineStore`, `RestoreBaselineCommandImpl`.

**Other branches that fail loudly:**
- `DocxTextReader`: malformed packages;
- `DomainSchema`: classpath fallbacks;
- `BundledDomainInitializer`: same or older version skipped;
- `JpaUserRepository`, `JpaDomainRepository`: null keys;
- `ConstraintViolationExceptionAdapter`, `MoveSolutionElementCommandImpl`,
  `AddUseCaseToRelationshipCommandImpl`, `RemoveUseCaseFromRelationshipCommandImpl`,
  `DomainCommandRegistrar`, `ProjectAssistantDefinitions`, `AbstractReviewableEntity`;
- `BulkIssueResolver`: at 76.5%, within a tenth of the target.

## Frontend

Codecov gets only the backend, so the Angular side was reviewed by flow. Each page or component
2.2 added (`git diff --diff-filter=A origin/master...79daaa09 -- requel-angular/src/app`) has a
Playwright spec:

| 2.2 page or flow | Spec |
|---|---|
| Organization definitions (admin) | `org-definitions-370` |
| Baselines list and compare | `baselines-500` |
| Document import and review; .docx and PDF; drafting from an idea | `document-import-503`, `document-import-563`, `draft-from-idea-511` |
| Domains list and view; domains in the wizard and on the overview | `domains-514`, `domains-516` |
| **Answering a domain question** | **`domain-answer-515` (new)** |
| Goal graph | `goal-graph-577` |
| Model page, element and relationship editors, C4 views, proposing a model | `model-584`, `c4-585`, `propose-model-587` |
| Project search box and page | `project-search-504` |
| Steps list | `step-list-505` |
| Traceability | `traceability-497`, `traceability-586` |
| Use case diagrams | `diagrams-576` |
| Review status, cell and filter | `review-approval-501` |
| Terms used chips | `terms-used-506` |
| Entity editor shell, not-found state | `editor-not-found-525` |
| Entity keys | `entity-keys-542` |
| Step actor roles | `step-actor-role-468` |
| Bulk issue actions | `bulk-issues-507` |
| Story acceptance criteria, EARS report | `story-criteria-578` |
| AGENTS, Gherkin and ReqIF reports | `agents-export-579`, `gherkin-export-496`, `reqif-export-512` |

`domain-answer-515` covers the flow:
1. a project gets the e2e domain;
2. on the overview, its question's Self-hosted position is chosen;
3. the answer's goal is added, the question shows resolved, and its follow-on question appears.

It passes locally against the packaged jar on MySQL.
