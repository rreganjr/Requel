# #509 — Reverse-engineering Requel's MCP server: findings

https://github.com/rreganjr/Requel/issues/509 · plan: `509-reverse-engineer-plan.md` ·
project export: `509-requel-mcp-project.xml`

## Summary

Claude ran the new `reverse-engineer-feature` prompt on `modules/mcp-server`, acting as the MCP
client over Streamable HTTP against a local 2.2.0-dev server on MySQL. The project "Requel MCP"
started from an import of `doc/samples/Requel.xml`.

- **Output.** 2 new actors (2 imported ones adopted), 26 goals, 9 use cases with 19 scenarios
  and 61 steps, and 4 stories. Every new entity is tagged `feature: mcp`, and all 26 goals hang
  under the 10 imported top-level goals.
- **Sources.** 59 sources (35 issues, 13 plans, 10 code files, `CLAUDE.md`) back 123 derived
  links and 6 citations.
- **Decisions.** 7 decisions from issues and plans are resolved Requel issues with their
  positions and arguments. 2 issue-versus-code conflicts were raised, and 2 superseded decisions
  are recorded as source precedence.
- **Re-runs.** Three more runs on unchanged inputs changed no count.
- **Bugs found.** The trial broke three times, each time on a real bug (section "Bugs the
  trial found"). The last two are fixed in this ticket; the first is fixed by a 2.1.1 hotfix on
  `master` and reaches 2.2 through the forward merge:
  - every MCP tool call over HTTP leaked a database connection, so the 11th call was a 401;
  - an export with source precedence failed its own schema;
  - deleting a story with two goals, or its project, failed.
- **Prompt.** The issue-set rule in the issue (line 1 of each commit) missed 12 of the
  module's 35 issues. The prompt was corrected, and three smaller lessons were folded into it.
- **Gaps.** Three more gaps are drafted as issues at the end, plus the hotfix issue for the
  connection leak.

## How the trial ran

- **Server:** the branch's build with `--spring.profiles.active=dev`, MySQL 8.0, writes on. A
  personal access token authenticated the client.
- **Client:** Claude, through a small Streamable HTTP client. It fetched the prompt with
  `prompts/get` and followed it with `tools/call`. Claude read the code in the checkout, and
  wrote what it read as a script of MCP calls so that a re-run repeats exactly the same calls.
- **Issues:** read through the public GitHub API from Ron's checkout (`gh` was not available to
  the client). The issue set came from `git log -- modules/mcp-server`.
- **Runs:** run 1 made 432 MCP calls, and a re-run makes 391. Before run 1 a partial run was
  thrown away (the project was deleted and imported again) after the connection leak stopped
  it.
- **Counts:** taken over MCP before and after each re-run (`getProjectContent`, `listSources`,
  `findEntitiesBySource`, `getEntitySources`).

## What came out well

- **Use cases from code.** The read path (`McpReadService.callTool`), the write path
  (`McpWriteService.call`), the prompts and the resources each gave a use case. Each primary
  scenario follows the code's order: rate limit, gateway, result, audit.
- **Code exceptions became exception scenarios naturally.** Examples: writes off, a denied
  command, a caller mistake as invalid params, a missing prompt argument.
- **Rules the code enforces became low-level goals with a one-line code excerpt as fragment
  text.** Examples: writes opt-in, calls run as the user, every call audited and rate-limited,
  tools generated from the catalog.
- **Intent came from the issues, not the code.** The code says nothing about why the gateway
  exists, why tracker items become goals, or why severity matters. The 12 issue-derived goals
  and 4 stories carry that.
- **Decisions are where the issues paid off most.** The transport choice, the write identity,
  denying file commands, the catalog-generated tools, the resource index and gating
  `ingest-document` all live only in issues and plans. Each is now a resolved issue with the
  rejected options as positions.
- **Re-runs are clean.**
  - Every upserted entity came back UNCHANGED.
  - `EditIssue` reused each issue by its text, and `EditPosition` reused each position.
  - `AssignTag` and the container adds changed nothing.
  - `EditGoalRelation` refused the 28 existing relations.
  - Only `EditArgument` needed a read first (14 skipped).

## What came out poorly

- **Exception scenarios named as sentences without an actor subject.** For example, "Read of a
  project the user cannot read is refused". The lexical assistant raised 4 MEDIUM issues
  because the subject is not an actor. The prompt now says to name a scenario for what its
  actor does. The trial's names predate that.
- **Scenario grain varies.** The read use case covers 20 read tools in one scenario, while
  `draftAnnotation` gets a use case of its own. One scenario per read family (content, search,
  traceability, baselines) would be closer to how a client uses them. That is a modelling
  choice, not a tool gap.
- **Some goals restate code.** "Every MCP tool and input is described" and "The MCP audit
  table is changed only by new migrations" read as implementation rules. The guideline goals
  are tagged `constraint`, which keeps them apart; the other is borderline.
- **Lexical noise.**
  - The text triggered 320 LOW lexical issues (glossary candidates, "vague" words such as
    "tool" and "entity").
  - With their positions they take about 0.43 MB of the 0.75 MB export, and the project's
    content is 198k of the 400k characters `getProjectContent` allows.
  - Another feature or two this size would need `annotations=none` to stay under the limit.
- **Behaviour outside the code path.**
  - Authentication (`McpResourceServerConfig`), the deny list (`GatewayPolicyConfig`) and the
    transport and write switches (`application.properties`) decide what the MCP server does,
    but none of them is under `modules/mcp-server`.
  - The trial followed them, and the prompt now says to.
  - As a result 6 scenarios and 14 goals have no `PATH` under `modules/mcp-server`, which the
    issue's AC asks of every entity (see "Acceptance criteria").

## Which relation a code link should be

All code links in the trial are `DERIVED_FROM`: the entity was read from that file. That is
right for a reverse-engineered project. Two other relations show up in the model:

- **Implemented by.** Most of the 26 goals are realized by code other than the file they were
  read from. "MCP writes are opt-in" is read from `McpWriteService` but also realized by
  `McpPromptService.offered()` and `McpReadService.aiReviewRequestOffered()`. Once
  requirements come first and code follows, this is the link wanted, and it has a different
  lifecycle: it appears when code is written, not when it is read.
- **Verified by.** Every rule goal has a test that pins it: `McpWriteServiceTest`,
  `McpPromptServiceTest`, `McpPromptsResourcesIT` and others.

Recommendation: two more `SourceLinkRelation` values, `IMPLEMENTED_BY` and `VERIFIED_BY`, not
a separate code-link record.

- A code file is already a `PATH` source.
- A link already carries a fragment, hashes and an ingest time.
- Precedence and the export schema already handle relations by name.
- A separate record would duplicate all of that.

Like `CITES`, the new relations take no part in an ingest decision (gap 1).

## Drift-check precision

Sources record a content hash at ingest, and nothing compares it later. The trial shows
file-level links are too coarse for a useful drift check:

- `McpWriteService.java` backs 14 entities and `McpReadService.java` 12. Any edit to either
  would flag them all as "code changed since linked". This ticket's own edit to
  `McpWriteService`'s javadoc would have flagged 14 requirements, none of which changed.
- The fragment text the trial recorded for a rule is a one-line code excerpt, for example
  `rateLimiter.check(McpClientContext.clientId(), name)`. Hashing that excerpt, not the file,
  would flag only the rules whose code changed.
- Line ranges would move on every unrelated edit above them, so they are worse than symbols.

Recommendation:

- The client sends a symbol (`McpWriteService#call`) as the fragment, and the hash of that
  symbol's source as the fragment hash.
- A check tool, run by the client or CI in the checkout, recomputes the hashes for the linked
  symbols and sends them.
- Requel marks the linked requirements as it marks stale annotations (#270).
- Requel still never reads code (gap 2).

## Issue-versus-code conflicts

| Raised on | Says | Code | Class |
| --- | --- | --- | --- |
| "MCP writes are opt-in" | #69 and #242: `requel.gateway.write.enabled` defaults to false | `@Value` default false, but the shipped `application.properties` sets true; `McpWriteService`'s javadoc said "default false" | Unrecorded change (no issue records the switch to on) |
| "Every MCP tool call passes a rate-limit check" | `McpRateLimiter`'s javadoc and a comment in `callTool`: the limiter covers the hand-rolled JSON-RPC server too | #98 retired that server | Stale comment |

Both were raised as open Requel issues citing the issue and the code (`CITES`). Both are fixed
in this ticket (the comments were wrong, not the code), and resolved in the project with a
position saying so.

## Superseded decisions

| Earlier | Later | Caught by |
| --- | --- | --- |
| #69: ship a local stdio MCP bridge (`mcp-bridge` module) | #98: native Streamable HTTP; `mcp-remote` only for stdio-only clients | Time order: no `mcp-bridge` module exists, and #98 says why. Recorded as #69 defers to #98. |
| #82: SSE is the verified transport; decide on Streamable | #98: Streamable HTTP only | Time order. Recorded as #82 defers to #98. |
| #69: writes default to false | Shipped `application.properties`: on | Missed by time order: no later issue says it. Caught by comparing the issue to the code, and raised as a conflict instead. |

Time order and authority catch a reversal that a later issue states. A reversal made in code
alone, with no issue, shows up only as an issue-versus-code conflict, which is what the prompt's
conflict rule is for.

## Entities by origin

By each entity's main source (the one its upsert used):

| Type | Code | Issues | Guidelines | Imported, adopted |
| --- | --- | --- | --- | --- |
| Actors | 1 | 1 | 0 | 2 |
| Goals | 12 | 12 | 2 | 0 |
| Use cases | 9 | 0 | 0 | 0 |
| Scenarios | 15 | 4 | 0 | 0 |
| Stories | 0 | 4 | 0 | 0 |

Plans were never the main source but are a further source on 22 entities. Counting every
`DERIVED_FROM` link, 47 entities link to an issue, 41 to code, 22 to a plan and 2 to the
guidelines.

**Issue noise.** 16 of the 35 issues produced nothing:

- 3 are release epics (#375, #420, #520), whose commits only bump the version;
- 8 changed only tests or the build file under the module (#241, #257, #270, #319, #331,
  #342, #348, #505);
- 2 made changes elsewhere that the module only had to keep compiling (#103 in the CLI, #400 in
  the UI);
- 2 built code that later issues replaced (#43's hand-rolled JSON-RPC server, #82);
- #449's detail is in a private security advisory the client cannot read.

All 35 are recorded as sources, the 16 with a note saying why they added nothing. Of the 19
that did contribute, the "Why" and "Decisions" sections carried almost everything. The step
lists and file lists in the plans were noise for this purpose.

## The issue set from commits

The issue's rule ("line 1 of every commit is the issue URL") found 23 issues. It missed 12,
because 12 of the module's 50 commits predate the convention:

- `#69 MCP command gateway: … (#79)`;
- `Generate MCP write tools from the shared GatewayCommandCatalog (#107)`;
- `500: Project baselines … (#544)`.

Each names its issue at the start of line 1 (`#69 …`, `500: …`) or in a `Closes #n` line in
the body. The missed issues include #69, which created the MCP server, and #98, which chose its
transport.

The prompt now reads `git log --format=%B` and takes the issue each commit is for: the URL or
number line 1 starts with, or the one a closing keyword names. A trailing `(#n)` is the pull
request. Other issues a message mentions are context.

A plan found by issue number also misses plans named otherwise (#69's is
`issue_mcp_command_gateway.md`). The prompt now also reads the documents an issue links to.

## Bugs the trial found

1. **Every MCP tool call over HTTP leaked a database connection.**
   - What happened: the Streamable HTTP transport answers over SSE, which completes on an ASYNC
     servlet dispatch. The MCP security chain authorized every dispatch type. The token filters
     run once per request, so the async dispatch had no authentication and was refused. That
     threw before the request's open `EntityManager` was closed, and its connection never went
     back to the pool.
   - Effect: with the default pool of 10, the 11th tool call was a 401, and so was every request
     after it, logins included.
   - Fix, in the 2.1.1 hotfix (issue 4 below), not this ticket: `McpResourceServerConfig` lets
     ASYNC and ERROR dispatches through. The original request was already authorized. The trial
     ran on a build with that change; 25 tool calls in a row then all returned 200.
   - Test, in the hotfix: `McpStreamableHttpIT`, which fails without the fix.
   - Scope: this has been in every release since #98. The UI's event stream on the `/api/**`
     chain is not affected; 12 opened-and-dropped streams left nothing behind.
2. **An export with source precedence failed `project.xsd`.**
   - What happened: `ExternalSourceXml` had no `propOrder`, so JAXB wrote `defersTo` before
     `sourceLink`, the reverse of the schema's sequence. Only a source with both failed. The
     existing round-trip test put the precedence edge and the citation on different sources.
   - Fix: `propOrder = { "links", "defersTo" }`.
   - Test: `ProjectXmlStreamingRoundTripIT` now gives the deferring source a citation too, and
     fails without the fix.
   - The trial's export validates, and re-imports with the same counts (59 sources, 123 links,
     6 citations, 2 edges).
3. **Deleting a story with two goals or two actors failed** with
   `ConcurrentModificationException`, and so did deleting its project.
   - What happened: `DeleteStoryCommandImpl` removed each goal and actor while iterating the
     story's own set. `DeleteUseCaseCommandImpl` already copies its sets.
   - Fix: iterate copies.
   - Test: `StoryCommandTest.deleteStoryWithTwoGoalsAndTwoActors`, which fails without the fix.

## Re-run results

| | Run 1 | Runs 2–4 |
| --- | --- | --- |
| Upserts (actors, goals, use cases, scenarios, stories) | 51 CREATED, 9 primary scenarios adopted | 60 UNCHANGED |
| Goal relations | 28 written | 28 refused as existing |
| Decision and conflict issues | 9 written | 9 reused by text |
| Arguments | 14 written | 14 skipped after `getAnnotations` |
| Counts compared before and after (20 kinds) | | no change |

Reading before writing was needed only for arguments. Issues and positions dedupe by text, and
relations, tags and container adds are idempotent or refused. Two things still take bookkeeping
in the client (gap 3):

- **The primary scenario.** `EditUseCase` creates a primary scenario with no source. The client
  must edit its steps directly, `LinkSource` it, and on later runs find it with
  `findEntitiesBySource` and upsert it.
- **Shared step names.** Step names are unique across the project, so a reused step ("records
  the call in the MCP audit") must be sent by id, which the client looks up first.

## Acceptance criteria

| AC | Result |
| --- | --- |
| `prompts/list` has the prompt; its text names the tools and the source and tag rules | Met: listed with writes on, and `McpPromptServiceTest` checks the text. |
| Use cases, scenarios, steps, actors and goals exist, each tagged `feature: mcp` and linked to a `PATH` under `modules/mcp-server` | Partly met. All 62 tag-able entities are tagged; steps cannot carry a tag (`AssignTag` refuses `Step`). 37 have a `PATH` under the module. The other 25 come from issues, or from code outside the module (security, policy, configuration): 18 of them have another `PATH` (a plan, `CLAUDE.md` or code elsewhere), and 7 have only issue sources. The AC predates the scope comment that added issue-derived entities. |
| Every issue referenced by a commit under `codePath` is a source, and its entities link to it | Met: 35 issue sources. |
| At least one decision is a resolved issue with its chosen position | Met: 7. |
| Top-level goals are the `Requel.xml` goals, with the new goals related to them | Met: 10 unchanged, and each new goal Supports or Refines at least one (28 relations). |
| A re-run creates no duplicates | Met: three re-runs, no count changed. |
| Findings written, gaps filed | This report, and the `gh` block below. |

The imported project's 4 actors and 2 use cases were not replaced. "Project User" and "System
Admin" fit and were adopted with a source link. "Automated Assistant", "Interactive User" and
the two login and project-creation use cases are outside this feature and stay as they were.
The prompt has no rule for retiring an imported entity, and shouldn't: a feature-scoped run
can't know what the rest of the project needs.

## Gaps, drafted as issues

### 1. Code links: implemented-by and verified-by relations

**Why.** A reverse-engineered requirement points at the code it was read from (`DERIVED_FROM`).
Once a requirement comes first, the link wanted is the code that realizes it and the tests that
pin it. #509's trial found most rule goals realized in more than the file they were read from
(`doc/work/2.2/509-reverse-engineer-findings.md`, "Which relation a code link should be").

**Work.**

- `SourceLinkRelation` gains `IMPLEMENTED_BY` and `VERIFIED_BY`. Like `CITES`, they carry no
  fragment hash and never affect `UpsertFromSource`.
- `LinkSource`, the export schema and import take them.
- Traceability (#497) shows, per goal, whether it has implementing code and a verifying test.

**Acceptance criteria.**

- A goal can be linked to a code path as implemented-by and to a test as verified-by, over the
  gateway and MCP.
- Both survive export and import.
- The traceability page lists goals with no verifying test.

**Out of scope.** Reading code, and a drift check (separate issue).

### 2. Drift check for code-linked requirements

**Why.** Sources store a content hash at ingest, but nothing compares it later, so a
requirement read from code says nothing when that code changes. #509's trial shows file-level
links are too coarse: one file backs up to 14 requirements
(`doc/work/2.2/509-reverse-engineer-findings.md`, "Drift-check precision").

**Work.**

- The reverse-engineer prompt records a symbol (`Class#method`) as the fragment of a code
  link, and the hash of that symbol's source as its fragment hash.
- A gateway command, `CheckSourceHashes`, takes a project, a source and a list of
  (fragment, current hash). Requel marks each link whose hash differs as "source changed since
  linked" (#270's stale flag), and clears the mark when the hash matches again.
- A `requel` CLI command computes the current hashes in a checkout and calls it, so CI can run
  it.

**Acceptance criteria.**

- Changing one method marks only the requirements linked to that method.
- The open-issues and traceability views show the mark.
- Requel never receives code, only paths, symbols and hashes.

**Out of scope.** Line-range fragments, which move on unrelated edits.

### 3. Ingest bookkeeping a client still does by hand

**Why.** #509's re-runs were clean, but only because the client did four things itself
(`doc/work/2.2/509-reverse-engineer-findings.md`, "Re-run results").

**Work.**

- `EditArgument` reuses an argument with the same text on the same position, as `EditIssue`
  and `EditPosition` already do.
- An issue (and its positions) can carry `CITES` links, so a decision points at the issue or
  plan it came from instead of naming it in its text.
- `UpsertFromSource` with `EditUseCase` takes the primary scenario's steps, and links the
  primary scenario to the same source and fragment.
- `AssignTag` accepts `Step`, and a `listTags` read returns a project's tags with their ids.

**Acceptance criteria.**

- A re-run that repeats every call of a first run changes nothing, with no reads made only to
  avoid duplicates.
- A decision's sources are listed by `getEntitySources`.

### 4. Hotfix: MCP tool calls over HTTP leak a database connection

**Why.** Since #98, every MCP tool call over HTTP leaks a database connection. On the default
pool of 10, the 11th call, and every request after it, logins included, is a 401 until the
server restarts. Found by #509's trial (`doc/work/2.2/509-reverse-engineer-findings.md`,
bug 1).

The Streamable HTTP transport answers over SSE, which completes on an ASYNC servlet dispatch.
The token filters run once per request, so that dispatch has no authentication, and the MCP
security chain refuses it. The refusal throws before the request's open `EntityManager` is
closed, so its connection never goes back to the pool.

**Work.** On a hotfix branch from `master`:

- `McpResourceServerConfig` lets ASYNC and ERROR dispatches through; the original request was
  already authorized.
- New `McpStreamableHttpIT`: 12 tool calls over the MCP endpoint through MockMvc, each
  completed with its async dispatch. It fails without the fix.
- The 2.1.1 version bump and user-facing docs.

It reaches `release/2.2` through the forward merge after the tag.

**Acceptance criteria.**

- `McpStreamableHttpIT` passes on `master`.
- 25 tool calls in a row over HTTP all return 200.
- Requel 2.1.1 is tagged and its artifacts built.

```bash
cd ~/gh-acc/rreganjr/Requel
gh issue create --repo rreganjr/Requel --label enhancement --label modeling \
  --title "Code links: implemented-by and verified-by relations" \
  --body-file <(sed -n '/^### 1\./,/^### 2\./p' doc/work/2.2/509-reverse-engineer-findings.md | sed '1d;$d')
gh issue create --repo rreganjr/Requel --label enhancement --label living-document \
  --title "Drift check for code-linked requirements" \
  --body-file <(sed -n '/^### 2\./,/^### 3\./p' doc/work/2.2/509-reverse-engineer-findings.md | sed '1d;$d')
gh issue create --repo rreganjr/Requel --label enhancement --label gateway \
  --title "Ingest bookkeeping a client still does by hand" \
  --body-file <(sed -n '/^### 3\./,/^### 4\./p' doc/work/2.2/509-reverse-engineer-findings.md | sed '1d;$d')
```

The hotfix issue (4) goes on the `v2.1.1` milestone and the Requel 2.1 board:

```bash
cd ~/gh-acc/rreganjr/Requel
gh issue create --repo rreganjr/Requel --label bug --label gateway --milestone v2.1.1 \
  --title "MCP tool calls over HTTP leak a database connection; the 11th call is a 401" \
  --body-file <(sed -n '/^### 4\./,/^```bash/p' doc/work/2.2/509-reverse-engineer-findings.md | sed '1d;$d')
./scripts/add-milestone-issues-to-project.sh 2.1.1
```
