# #565 Review 2.2 test coverage and add tests where it is thin — plan

https://github.com/rreganjr/Requel/issues/565

## Summary

Review test coverage of the code 2.2 added, test the risky gaps, and record what is left and why.
This is the last ticket before the 2.2 release (#520), after #552 (Angular 22).

Where 2.2 stands (Codecov, `release/2.2` at 9628483, before #602):
- project coverage is 76.65%;
- 48 PRs merged into `release/2.2`, and four merged below Codecov's patch target: #564 (#503
  document import, 64.4%), #566 (#511 draft from an idea, 67.7%), #571 (#515 domain option
  bundle, 64.9%) and #593 (#578 EARS report, 70.9%);
- 90 of the 392 main files 2.2 added or changed are below 76.65%, with about 2,100 lines
  uncovered or partly covered between them.

That is far more than the ticket's 3 points, so the scope below is the #503 files the ticket
names plus the riskiest of the rest. The review doc lists everything else, with why it was left.

## Locked decisions (review)

- **Scope:** the ticket's nine #503 files, brought to the project target, plus the top risks:
  authorization and security, the retry handler, and #571's bundle copier. The other files below
  target are listed in the doc, with a reason for each group.
- **Hard files:** test both.
  - `DevImportFixtureController` gets an IT on the dev profile.
  - `SpringAiAnalysisClient.analyzeAs` gets a unit test with a stubbed `ChatClient`.
- **Frontend:** check that every page and flow 2.2 added has a Playwright spec, and add a case
  only where one has none. Codecov only gets the backend, so the Angular side is reviewed by
  flow, not by line.

## How coverage is measured

The local JaCoCo aggregate (`modules/coverage-report`) is the same report Codecov reads. On #587 it
matched Codecov's patch figure exactly. Each file in scope is measured before and after, and the
doc gives both numbers. The target is the project figure at the time, 76.65%.

## Gaps and the tests for them

The gaps come from Codecov's line report for `release/2.2`.

### #503 files (ticket's list)

| File | Now | Gap | Test |
|---|---|---|---|
| `DocumentImportQueryController` | 36.7% | list, availability and read: 403 for a non-member, 404 for an unknown session | `DocumentImportIT` (existing context): reads as a stranger and for a missing id |
| `SpringAiAnalysisClient` | 43.7% | `analyze`, `analyzeAs`, usage and provider metadata | `SpringAiAnalysisClientTest`: a stubbed `ChatClient` returning text, a typed entity, usage, no usage, a failure |
| `ImportCommand` (CLI) | 54.0% | `start` options, `--json`, failures, the wait timeout | `ImportCommandTest`: a fake gateway for each path |
| `ProjectStreamTargetAccess` | 54.0% | `canSubscribeToImportSession`, an unknown or foreign target | Unit test with fake repositories: member, stranger, a session of another project, a missing session |
| `DevImportFixtureController` | 61.2% | the PROPOSE and MODEL fixtures, a bad mode | IT on the dev profile, in an existing dev-profile context if there is one |
| `JpaDocumentImportStore` | 66.7% | `fail`, `findCandidate`, deleting for a project and by age | `DocumentImportIT`: a failed extraction, retention purge, project delete |
| `DocumentImportService` | 73.7% | outcomes other than CREATED, link failures, edited payloads per type, `discard`, abandoned-session cleanup, warnings | `DocumentImportIT` and `ModelProposalIT`: one case per outcome and per edited type |
| `DocumentExtractionAssistant` | 76.4% | skip reasons, redaction records, `prepare` branches | `DocumentExtractionAssistantTest` |
| `DocumentImportCommandRegistrar` | 81.1% | already above target | none |

### Top risks outside #503

| File | Now | Why it ranks | Test |
|---|---|---|---|
| `RetryOnLockFailuresCommandHandler` | 51.7% | retry, give-up and key-clash paths are what save a run under contention, and only run on lock failures | `RetryOnLockFailuresCommandHandlerTest`: a handler that fails n times with each exception kind, then succeeds or gives up |
| `AuthorizationServerConfig` | 70.0% | the dev, CLI and registrar OAuth client seeding: who can get a token | Unit tests of the seeding methods against an in-memory client repository: first run, rerun, a changed redirect URI |
| `OrganizationDefinitionsController` | 41.7% | SystemAdmin-only reads | `OrganizationDefinitionsIT` (existing): a definition's detail, a missing key, a project user refused |
| `ProjectReadAccess` | 60.9% | who may read what | Unit test of each branch |
| `DomainBundleCopier` (#571) | 66.5% | writes into a user's project: use cases, scenario steps, links, tags | `DomainOptionApplyIT`: an option with a use case and scenario, a same-named use case with different steps, links to existing entities |
| `RestQueryGateway` and `GatewayQueryController` | 35.4% and 47.5% | the CLI's read path; each method maps an HTTP call | `RestQueryGatewayTest`: each method against a mock server, checking the URL and decoding |

### Below-target PRs not covered above

- #593 (EARS, 70.9%) and #566 (idea drafting, 67.7%). Their uncovered lines are checked against
  the files above (#566 shares `DocumentImportService` and `DocumentExtractionAssistant`). Whatever
  is left is tested if it is a user-visible path, and listed in the doc if not.

## Frontend check

- List every page and flow 2.2 added (`git diff` of `requel-angular/src/app` since 2.1).
- Match each against the e2e specs (`document-import-503`, `domains-514`, `c4-585`, …).
- Add a Playwright case only for a flow that has none.

## Review doc

`doc/work/2.2/565-coverage-review.md`:
- each 2.2 PR with its patch coverage, hits, misses and partials (all 48);
- the files below target, grouped:
  - tested here, with before and after;
  - left, with the reason: an interface or DTO, fails loudly, a dev-only path, covered by e2e
    only, a large file whose 2.2 change is covered;
- the frontend flow table.

## Step-by-step

1. Measure the baseline locally (aggregate, per file) and confirm it matches Codecov.
2. The #503 tests, then the top risks, measuring as I go.
3. The frontend flow table and any Playwright cases.
4. The review doc, the full verify, `commit.md`, `pr.md`.

## Test plan

- Each new test fails if the branch it covers is broken. Where it's cheap, I check that by
  flipping a condition.
- `mvn clean verify`, the Angular suite, and Codecov's patch check green on the PR.
- The #503 files are each at or above the target in the local aggregate, or the doc says why not.

## Out of scope

- Raising every file in 2.2 to the target.
- Changing production code, except where a test shows a bug. A bug found that way is fixed here
  and noted in the doc.
- Frontend line coverage in Codecov (uploading the e2e or unit coverage).

## Risks

- **Size.** The scope is above 3 points; the retro will show it. If a file turns out to need a
  refactor to be testable, I'll stop and ask rather than refactor.
- **CI time.** New cases go into existing ITs and their Spring contexts, and unit tests where a
  mock does, so CI gets no new contexts unless the dev-profile IT needs one.
- **Tests that pass for the wrong reason.** Where it's cheap, each test is checked by breaking
  the code under test once.

## AC mapping

| AC | Where |
|---|---|
| Review doc with each PR's patch coverage, gaps, tested and left | `565-coverage-review.md` |
| Tests for the high-risk gaps; #503 files at target or explained | The tests above; before and after in the doc |
| `mvn clean verify`, Angular suite, Codecov patch green | Verify script and the PR's checks |
