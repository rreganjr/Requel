# #509 — Reverse-engineer a feature's code into a Requel project

https://github.com/rreganjr/Requel/issues/509

Branch `509-reverse-engineer` from `release/2.2`, PR to `release/2.2`. Size 5, as the release
plan has it after the scope comment on the issue (code plus the issues and plans behind it).

## Summary

A fourth MCP prompt, `reverse-engineer-feature`, tells an AI coding client how to turn a
feature's code, and the issues and plans behind it, into a Requel project:

- use cases, scenarios, steps and actors from the code;
- goals and stories from the issues;
- resolved Requel issues from the decisions;
- every entity tagged with the feature and linked to where it came from.

The prompt is proven on Requel's own MCP server (`modules/mcp-server`) in a project
"Requel MCP" that starts from `doc/samples/Requel.xml`. The trial's findings, its gaps (drafted
as issues) and its XML export are checked in under `doc/work/2.2/`.

Review against the tree at `5ea405b0` (#508 merged):

- **The issue set is 23 issues, not 22.** #508 added a commit under `modules/mcp-server` after
  the comment was written. `git log -- modules/mcp-server` now gives #103, #242, #270–#274, #319,
  #331, #338, #342, #345, #348, #375, #387, #400, #420, #449, #497, #504, #505, #508 and #520.
  19 of them have a plan in `doc/work/<release>/`. The set is taken from commits at run time,
  so this needs no special handling.
- **`UpsertFromSource` covers every entity this needs except issues.** It wraps EditGoal,
  EditStory, EditActor, EditUseCase, EditScenario (whose `steps` array carries the steps),
  EditGlossaryTerm and EditNonUserStakeholder. A re-run of those is UNCHANGED or UPDATED, not a
  duplicate.
- **Decisions have no upsert.** A resolved issue is written with EditIssue, EditPosition and
  ResolveIssue, none of which UpsertFromSource wraps (an issue is an annotation, not a project
  entity). The same holds for goal relations (EditGoalRelation) and tag assignments
  (AssignTag). The prompt therefore tells the client to read what is already there before it
  writes those three. Whether that is reliable enough is a finding (decision 6).
- **`SourceLinkRelation` is `DERIVED_FROM` or `CITES`.** Code, issues and plans an entity was
  built from are `DERIVED_FROM`. A Requel issue raised over a conflict cites both sources with
  `CITES` (#273).
- **The gateway denies ImportProject and ExportProject.** The trial imports `Requel.xml` and
  exports the result through `/api/commands` with an admin session, as the UI does.
- **There is no `v2.3` milestone.** Gap issues are filed with no milestone, for triage.
- **Prompt arguments have no defaults.** `McpPromptService` replaces a missing optional argument
  with an empty string. `issueSource` needs a default of `github`, so `PromptDef` gains one.

## Locked decisions

1. **Prompt `reverse-engineer-feature`** in `mcp/prompts/reverse-engineer-feature.md`, bundled
   with #508's prompts. Arguments:

   | Argument | Required | Meaning |
   | --- | --- | --- |
   | `projectName` | yes | The project to write into. |
   | `featureTag` | yes | The tag every entity gets, e.g. `feature: mcp`. |
   | `codePath` | yes | The code to read, relative to the checkout root. |
   | `issueSource` | no, default `github` | How to read issues. `github` uses `gh`; anything the client can read (e.g. Jira through its connector) works the same way. |

   It is listed only when the write tools are on, as `ingest-document` is.
2. **What the prompt tells the client, in order:**
   1. Read the project (`getProjectContent`, `getOpenIssues`) so existing entities are matched,
      not duplicated.
   2. Find the issue set from `git log -- <codePath>`: line 1 of each commit is the issue URL.
      Read each issue through `issueSource`, and its plan in `doc/work/<release>/` by number.
   3. Ingest oldest first.
   4. Map sources to entities:
      - code → use cases, scenarios (primary, alternative, exception), steps in the "actor
        does / the system responds" form, actors (external systems included) and low-level
        goals for rules the code enforces;
      - an issue's "Why" and acceptance criteria → goals and stories;
      - an issue's decisions, and a plan's locked decisions and out-of-scope → resolved Requel
        issues with positions and arguments, on the entity they decide about;
      - CLAUDE.md "Development Guardrails" → goals tagged `constraint`;
      - bug issues only where the fix reveals an unstated requirement → an exception scenario
        or a goal.
   5. Record each entity's source with `UpsertFromSource`:
      - code and plans as `PATH`;
      - issues as `URL`;
      - a stable `fragment` per entity (the use case or rule name), so a re-run matches it.
   6. Hang new goals under the existing top-level goals with goal relations.
   7. Tag every entity with `featureTag`.
   8. Mark a decision a later issue reversed as superseded with source authority (#273). For
      current behaviour the code wins; for intent the newest closed issue wins.
   9. Where an issue or plan says one thing and the code another, raise a Requel issue citing
      both. Don't resolve it either way.
   10. Report CONFLICT and AMBIGUOUS upsert results, then read `getOpenIssues` and summarize.
3. **The trial is run by Claude in the workspace,** not in Ron's checkout:
   - Requel 2.2.0-dev on a local MySQL, started with `--spring.profiles.active=dev`;
   - Claude is the MCP client, over Streamable HTTP at `/api/mcp` with a PAT;
   - the prompt is fetched with `prompts/get` and followed as written;
   - the code is read from the workspace copy of the tree; the issue set and the issues come
     from Ron's Mac through the device shell (`git log`, and the public GitHub API, which needs
     no token for a public repo).

   A trial with Claude Code in Ron's checkout would test the same prompt and tools; it is
   left to whoever wants to re-run it.
4. **Trial inputs:** project "Requel MCP", imported from `doc/samples/Requel.xml`, tag
   `feature: mcp`, `codePath` `modules/mcp-server`. The 10 imported goals stay the top-level
   goals. Its 4 actors and 2 use cases are expected to be replaced, and the findings say what
   happened to them.
5. **Re-run:** the prompt is run a second time on the unchanged code and issues. The count of
   every entity type, source, link, tag assignment, goal relation and Requel issue is compared
   before and after.
6. **Findings report** `doc/work/2.2/509-reverse-engineer-findings.md`, with sections for:
   - what came out well and what came out poorly (actors for internal components, scenario
     grain, goals that restate code rather than intent);
   - which relation a code link should be: `DERIVED_FROM` for what was read, and where an
     entity wants "implemented by" or "verified by" instead, and whether that should be a new
     `SourceLinkRelation` or a separate code-link record;
   - drift-check precision: whether file-level `PATH` links are precise enough for a
     hash-compare follow-on, or need line ranges or symbols;
   - issue-versus-code conflicts, each classed as a stale decision, a bug or an unrecorded
     change;
   - superseded decisions: caught by time order and authority, or missed;
   - entity counts by origin (code, issues, plans, guardrails) and how much issue text was
     noise;
   - the re-run result, and whether reading before writing was enough for issues, relations
     and tags;
   - gaps, each with a drafted issue.
7. **Export sample** `doc/work/2.2/509-requel-mcp-project.xml`, the trial project's XML export.
   It is the start of keeping Requel's own requirements in Requel: Ron imports it into his
   instance to keep it.
8. **Gap issues** are drafted in the findings report and filed by Ron with one `gh` block, no
   milestone. A small gap that fits this ticket (a prompt wording fix, a missing allow-list
   entry) is fixed here instead.
9. **One PR.**

## Steps

1. `McpPromptService`:
   - `PromptDef` gains per-argument defaults; a missing optional argument gets its default;
   - add `reverse-engineer-feature`, writes-on only.
2. `mcp/prompts/reverse-engineer-feature.md`: the text in decision 2, naming the tools and
   commands it uses: `getProjectContent`, `getOpenIssues`, `runCommand` with `UpsertFromSource`,
   `EditIssue`, `EditPosition`, `EditArgument`, `ResolveIssue`, `EditGoalRelation`, `EditTag`,
   `AssignTag`, `AddSourceAuthority` and `LinkSource`.
3. Trial setup in the workspace:
   - MySQL, the built jar, the dev profile;
   - import `Requel.xml` as "Requel MCP";
   - create a PAT;
   - `tmp/509-mcp.py`, a small Streamable HTTP client (initialize, `tools/list`, `prompts/get`,
     `tools/call`).
4. Read the issue set and issues on the Mac into `tmp/509-issues/`, stage them into the
   workspace.
5. Run the prompt. Keep a run log of every call and result in `tmp/509-run-1.log`.
6. Re-run, `tmp/509-run-2.log`, and compare counts (decision 5).
7. Export the project to `doc/work/2.2/509-requel-mcp-project.xml`.
8. Write the findings report, with counts from a script over the export.
9. Docs:
   - `doc/guides/INSTALL.md` ("What an MCP client gets"): the fourth prompt;
   - `website/guide/integrations.html`: the same.

## Test plan

- **`McpPromptServiceTest`:**
  - four prompts with writes on, two with writes off;
  - `reverse-engineer-feature` fills in the project, tag and code path, and names the tools;
  - `issueSource` defaults to `github` and takes a given value;
  - a missing required argument is refused.
- **`McpPromptsResourcesIT`:** the running server lists four prompts, and a fetch of the new
  one names the project.
- **The trial** is the end-to-end test of the prompt, checked by the acceptance criteria below
  against the export and the run logs.
- `mvn clean verify`. No Angular or e2e change.

## Out of scope

- Requel reading or storing code, and server-side extraction from code (the issue's
  follow-on, after #503).
- Generating code from requirements.
- A drift check, a new `SourceLinkRelation` or an upsert for issues: each is a finding and a
  drafted issue, not built here.

## Risks

- **Volume.** 23 issues, 19 plans and 18 source files make a long run. `getProjectContent` has
  a size limit (`ProjectContentTooLargeException`); the project should stay well under it, and
  hitting it would be a finding.
- **Duplicates the upsert can't catch.** Requel issues, goal relations and tag assignments rely
  on the client reading first. The re-run check measures it.
- **The trial is one client following one prompt.** A different client may read the prompt
  differently; the findings say so rather than claim more.
- **Unauthenticated GitHub API limit (60 requests an hour).** 23 issues and their comments are
  about 46 requests, read once and cached in `tmp/`.

## Acceptance criteria → where

| AC | Where |
| --- | --- |
| `prompts/list` has the prompt; its text names the tools and the source and tag rules | `McpPromptServiceTest`, IT |
| Use cases, scenarios, steps, actors and goals exist, each tagged `feature: mcp` and linked to a `PATH` under `modules/mcp-server` | export, counted in the findings |
| Every issue referenced by a commit under `codePath` is a source, and its entities link to it | export, counted in the findings |
| At least one decision is a resolved issue with its chosen position | export |
| Top-level goals are the `Requel.xml` goals, with the new goals related to them | export |
| A re-run creates no duplicates | run logs, counts in the findings |
| Findings written; gaps drafted and filed | findings report, Ron's `gh` block |
