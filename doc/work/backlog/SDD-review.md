# Spec-driven development review: Requel against Kiro, spec-kit and Tessl

Written 2026-11-28 against `release/2.2` (`2.2.0-dev`). Source: Birgitta Böckeler,
[Understanding Spec-Driven-Development: Kiro, spec-kit, and Tessl](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)
(martinfowler.com, 15 October 2025). The tools were tried in September 2025 and change quickly, so
the tool descriptions below are as the article found them.

The question: Requel should become the place where requirements are built and maintained, and from
which "specs" are produced for AI agents to build and refactor code. Which ideas from the article
are missing from Requel, and what in Requel works against the living-document / spec goal?

## Summary

- **Requel already answers several of the article's main criticisms.** The article's tools assume
  developers write requirements alone, generate verbose markdown nobody wants to review, and have
  no way to say a spec is ambiguous. Requel was built for the opposite: stakeholders collaborating
  on a structured model, an IBIS issue/position layer for open questions, review assistants that
  flag ambiguity, approval (#501), and a byte-stable structural emit (#275).
- **Requel is missing the solution half and the code half.** All three tools go
  requirements → design/plan → tasks → code, with tasks citing requirement numbers. Requel stops at
  requirements. It has no stable requirement IDs, no design or task layer, no memory-bank /
  constitution output, and no link from a requirement to the code or test that implements it.
- **The biggest thing pulling Requel away from "living spec" is where the spec lives.** Every tool
  in the article keeps the spec as files in the code repo, versioned and reviewed with the code.
  Requel's spec lives in a server database and leaves only as a whole-project XML export or a
  whole-project ticket. Nothing ties a Requel change to a code change, so the two drift apart
  without either side noticing.
- **The unit of work is wrong for agents.** Requel's unit is the project. Agents and the article's
  tools work in changes (one feature, one bug, one branch). Requel needs a change- or feature-scoped
  slice of the spec, and a diff since the last baseline.
- **Recommended order:** stable requirement IDs and a requirements emit (fold into the #383 work),
  feature/change-scoped emit, a steering/memory-bank emit, code and test links with drift
  detection, then a design/tasks layer once #383 decides the solution-side model. Details in
  "Recommendations".

## Terms from the article

- **Spec:** a structured, behaviour-oriented, natural-language artifact (or set of them) that
  describes functionality and guides a coding agent. The nearest older thing is a PRD.
- **Memory bank:** context that applies to every AI session in a codebase (product overview, tech
  stack, structure, rules), as opposed to a spec, which applies to the tasks that create or change
  one feature. Kiro calls it *steering*; spec-kit calls it the *constitution*; Tessl uses
  `KNOWLEDGE.md` and `AGENTS.md`.
- **Three levels**, each building on the last:
  - **spec-first:** a spec is written before the task and used for it;
  - **spec-anchored:** the spec is kept after the task and used to evolve and maintain the feature;
  - **spec-as-source:** the spec is the only thing humans edit; code is generated from it.

Requel's goal is **spec-anchored**: the project is kept and maintained, and specs are emitted from
it. Spec-as-source is out of scope (#509 rules out generating code from requirements), which is the
right call given the article's warning about it.

## The tools and Requel side by side

| | Kiro | spec-kit | Tessl | Requel |
|---|---|---|---|---|
| What it is | VS Code-based IDE | CLI + slash commands for many assistants | CLI that also runs as an MCP server (private beta) | Web app with a model, CQRS API, MCP server and CLI |
| Level (article's view) | spec-first | spec-first in practice, claims anchored | aims at spec-anchored, exploring spec-as-source | aims at spec-anchored |
| Spec form | 3 markdown files: `requirements.md`, `design.md`, `tasks.md` | ~8 markdown files per spec (spec, plan, tasks, research, data-model, …) | One `.spec.md` per code file, with `@generate` / `@test` tags and an API section | A typed model: goals (with relations), actors, stakeholders, stories, use cases, scenarios, steps, glossary, sources |
| Where it lives | In the repo | In the repo, one branch per spec | In the repo, next to the code it generates | In Requel's database; out as XML export, report generators, MCP reads |
| Requirement shape | User stories with GIVEN/WHEN/THEN acceptance criteria | Template-driven spec | Functional description per module | Stories (text only), use cases with scenarios and actor/system steps; Gherkin export planned (#496) |
| Workflow | Requirements → Design → Tasks | Constitution → Specify → Plan → Tasks | Spec ↔ code, both ways | Author / import / ingest → assistant review → issues resolved → approve (#501) → emit |
| Memory bank | Steering: `product.md`, `structure.md`, `tech.md` | Constitution (immutable principles) | `.tessl/framework`, `KNOWLEDGE.md`, `AGENTS.md` | None emitted. Project text and glossary are context for Requel's own assistants only |
| Design / tasks | Yes; tasks cite requirement numbers | Yes (plan, tasks, data-model, api) | Generated code is the "task" | No |
| Open questions | Not called out | Checklists and clarification markers inside the files | Not called out | First-class: issues with positions and arguments, severity, must-resolve, stale detection |
| Spec review aid | Per-task change review UI | Embedded checklists (the agent may ignore them) | None noted | Lexical and AI review assistants, approval with "changed since approval" |
| Link to code | Tasks run in the IDE | Branch per spec | `GENERATED FROM SPEC - DO NOT EDIT` header; spec ↔ file sync | `PATH` source locators (#272), reverse-engineering trial planned (#509) |
| Code → spec | No | No | `tessl document --code` | #509 (MCP prompt, planned) |
| Determinism | n/a | n/a | Regenerated code varied from run to run | Structural emit is byte-stable by design (#275) |
| Who writes the spec | The developer | The developer | The developer | Stakeholders with per-type permissions, plus AI ingest |

## Where Requel is already ahead

These map directly onto the article's criticisms, and are worth protecting as Requel grows.

1. **Not just for developers.** The article notes that the demos assume developers do the
   requirements analysis, and asks whether SDD suits product people or mixed teams; large, unclear
   problems need product skills and stakeholder research. Requel's stakeholders, per-type
   permissions and approval (#501) are built for exactly that.
2. **Open questions have somewhere to go.** spec-kit embeds checklists and clarification markers in
   markdown and hopes the agent honours them. Requel's issues are records with severity,
   must-resolve, positions that can apply a fix, and stale detection (#270). Unresolved
   must-resolve issues block approval (#501). That is a real "definition of ready" rather than a
   checklist in a file.
3. **Ambiguity is checked, not hoped away.** Tessl got different code from the same spec and found
   a more precise spec helped, which the author ties to how hard unambiguous specs are to write.
   Requel's lexical and AI review definitions (#263, #265, #266) exist to find vague wording,
   missing actors and conflicts before anything is emitted.
4. **Deterministic output.** The structural half of the ticket emit is byte-stable (#275), so
   "what changed" is a text diff. None of the article's tools can say that about their output.
5. **Agents read it live.** Requel's MCP server lets an agent read the current spec instead of a
   copy that may be stale. Tessl is the only tool in the article that also runs as an MCP server.
6. **Provenance and precedence.** Sources, `DERIVED_FROM` / `CITES` links and source authority
   (#272, #273) let Requel say where a requirement came from and which document wins. The
   article's tools have nothing like it.
7. **Functional and technical are kept apart.** The author found it hard to know when a spec should
   stay functional, and notes the industry's poor record at separating requirements from
   implementation. Requel's model is purely the problem side. That is a strength, as long as the
   solution side is added as a separate, linked layer rather than mixed in (see gap 2).

## Concepts in the article that Requel lacks

Each item says what the idea is, what Requel has today, and what would close the gap.

### 1. A memory bank / steering / constitution output

**Idea.** Context every agent session needs, independent of the feature: what the product is, who
it is for, the vocabulary, the rules that apply to every change. Kiro's steering files, spec-kit's
constitution.

**Requel today.** It holds most of the product half: project text, goals, actors, stakeholders,
the glossary, and (once #513 sets the convention) constraint goals tagged `constraint`. Policy definitions (#265)
are close to a constitution, but they apply to *reviewing requirements*, not to the code an agent
writes. None of it is emitted in a form an agent loads every session.

**Suggestion.** A bundled report generator that emits a steering file: product purpose (project
text), actors and stakeholders, glossary (canonical terms and alternates, so the agent names things
the same way the requirements do), and constraint goals as rules. Output as `AGENTS.md`-style
markdown, byte-stable like the ticket emit. Optionally a "principle" marker on goals (or the
`constraint` tag from #513) so a project can say which goals belong in every session. Tech stack
and structure are not Requel's to own; the file should leave a marked section for them or say that
they belong in the repo's own files.

### 2. The solution side: design and tasks

**Idea.** Kiro and spec-kit both go requirements → design/plan → tasks, and tasks cite requirement
numbers. That chain is what lets an agent work in small, reviewable steps.

**Requel today.** Nothing past requirements. #383 already names this gap (components, interfaces,
build order) and the comment on #383 says `design.md` / `tasks.md` need either a solution-side
model or an EMIT assistant kind, which does not exist yet (`REVIEW`, `POLICY`, `CORPUS` only;
`EXTRACT` is planned in #503).

**Suggestion.** Keep the design and tasks out of the requirements model, and decide in #383
between: (a) solution-side entities (components, interfaces, data entities) linked to goals and
use cases; or (b) an `EMIT` definition that drafts `design.md` / `tasks.md` from the requirements
plus the repo, with Requel holding only the trace links. Option (b) is lighter and matches the
article's preference for small iterative steps; option (a) is what makes traceability from task to
requirement checkable. Either way, tasks should cite stable requirement IDs (gap 3).

### 3. Stable requirement IDs

**Idea.** Kiro's tasks point back at requirement numbers. Anything that cites a requirement (a task,
a commit, a test, a PR) needs an ID that survives edits, export and import.

**Requel today.** Entities have database-derived ids (`ACT_1`, `GOAL_12` in the export). They are
not meant to be cited, and the ticket emit numbers goals by creation order, which renumbers when
one is deleted.

**Suggestion.** A per-project, human-readable key per entity (`G-12`, `UC-3`, `UC-3.S2`), assigned
once, never reused, carried by export/import and shown in every emit and in the UI. This is small,
unlocks gaps 2, 4 and 5, and fits naturally into the requirements-emit generator that the #383
comment already proposes.

### 4. Links from a requirement to the code and tests that realize it

**Idea.** Tessl ties each spec to the file it generates and marks tests with `@test`; Kiro links
tasks to requirements. The spec knows where it is implemented and how it is checked.

**Requel today.** Source links have two relations, `DERIVED_FROM` and `CITES`. A `PATH` source can
point at a file, and a source records a content hash at ingest. Nothing says "implemented by" or
"verified by", and nothing compares the hash with the file later.

**Suggestion.**
- Add `IMPLEMENTED_BY` and `VERIFIED_BY` relations (or a separate code-link record using the same
  shape as #272's sources), with `PATH` plus an optional line range or symbol, and a commit.
- **Drift detection:** an MCP tool or CLI command that a coding agent or CI runs in the checkout,
  sending current hashes for the linked paths; Requel marks the linked requirements "code changed
  since linked", the same way #270 marks stale annotations and #501 marks "changed since approval".
  Requel still never reads or stores code (the #509 boundary holds).
- The traceability page (#497) gets two more columns and two more gap kinds: a goal or use case
  with no implementation link, and one with no verification link.

This is the piece that makes Requel *spec-anchored* rather than spec-first: without it, a project
can be kept forever and still say nothing about whether the code matches.

### 5. A spec per change, not just per project

**Idea.** spec-kit cuts a branch per spec, which the author reads as a spec living for one change
request. Kiro's whole workflow is per feature or per bug. The agent gets the slice it needs.

**Requel today.** The unit is the project. The ticket emit renders the whole project. Tags group
entities, and #500 will add baselines and diffs, but there is no "the spec for this change".

**Suggestion.**
- **Scoped emit:** a report generator parameter that limits output to a tag (a feature) or to a set
  of IDs, pulling in the actors, glossary terms and open issues those entities touch.
- **Delta emit:** with #500, emit what changed since a baseline as a change spec: added, edited and
  removed requirements, plus open issues on them. That is the per-change artifact the article's
  tools produce by hand, but derived from the living model instead of replacing it.
- Optionally a lightweight *change* record (title, external ticket or branch, the entities in
  scope) so a PR can name the change and the change can name the PR.

### 6. Acceptance criteria on stories

**Idea.** Kiro writes each requirement as a user story with GIVEN/WHEN/THEN acceptance criteria;
the #383 comment adds EARS phrasing.

**Requel today.** Stories are a name, text and a `Success` / `Exception` type, linked to goals and
actors. The ticket emit counts them and does not render them. Structured behaviour lives in use
case scenarios, and #496 will export those as Gherkin once #468 gives steps an actor role.

**Suggestion.** Either give a story an ordered list of acceptance criteria (each annotatable and
reviewable, each with an ID), or state plainly that the scenario is where acceptance criteria live
and offer "create a scenario for this story" as the path. Today a team that works in stories (most
teams, and every SDD tool) has no structured place to put the criteria an agent will test against.
Render stories in the ticket emit.

### 7. Interface contracts

**Idea.** Tessl's spec has an API section listing what a module exposes to the rest of the code, so
maintainers keep control of interfaces even when the body is generated.

**Requel today.** No interface concept. It belongs on the solution side (gap 2) and in #383's
OpenAPI / AsyncAPI candidates. Worth naming in #383 so it is not lost: a use case's system steps
are the natural source of an interface list.

### 8. Spec granularity matching problem size

**Idea.** The author's central complaint about Kiro and spec-kit: one workflow for every size of
problem. Kiro turned a small bug into four user stories with sixteen acceptance criteria; spec-kit
was overkill for a medium feature. The article's 2x2 of problem size against problem clarity says
heavy specs fit large, unclear problems.

**Requel today.** Requel has no notion of size either, and it leans heavy: use cases, scenarios
and steps are the richest structure in the model. See "What pulls Requel away", item 4.

**Suggestion.** Make the light path first-class: a goal or story with acceptance criteria, emitted
on its own, is a complete spec for a small change. Use cases and scenarios become the tool for
large or unclear problems, not the default. The import (#503) and domain bundle (#515) flows
should be able to produce the light shape.

### 9. Repeatability as a review criterion

**Idea.** Tessl showed that the same spec gives different code, and that more specific specs give
more repeatable results.

**Suggestion.** A bundled review definition aimed at agent-readiness rather than general quality:
would two implementers produce observably different behaviour from this text? Flag unstated
limits, error behaviour, ordering, defaults and units. This is a policy definition (#265) with a
different prompt, so it needs no new machinery.

## What pulls Requel away from the living-document / spec goal

### 1. The spec is not next to the code

Every tool in the article keeps the spec in the repository: versioned with the code, reviewed in
the same PR, branched with the change. Requel's spec is in a database on a server. The only
file-shaped outputs are the XML export (complete, but not something anyone reviews in a PR) and
report generators (one-way). Consequences:

- a code change and the requirement change that motivated it cannot be reviewed together;
- an agent working offline, or in CI, has nothing to read unless it can reach Requel's MCP server;
- nothing fails when code and spec diverge.

**What would help:** an emit-to-repo flow where the scoped and steering generators (gaps 1 and 5)
write files into the repo, each stamped with the project version fingerprint and requirement IDs,
plus the drift check in gap 4. Requel stays authoritative (the decision recorded in
`entity-provenance-notes.md`); the files are a generated, read-only view, like Tessl's
`DO NOT EDIT` header in reverse. A canonical, diff-friendly text serialization of the model (one
file per entity, stable ordering) would go further and let the model itself be reviewed in a PR,
but that is a bigger decision and is not needed first.

### 2. Emit is one-way and whole-project

The ticket emit is good, but it is the whole project, and there is no path back. Agents need the
slice for one change (gap 5); reviewers need the change since last time (#500). And nothing comes
back from the code except through a human or the #509 prompt. Tessl's two-way sync is the far end
of this; Requel does not need that, but it does need the drift signal in gap 4 so the living
document knows when it has stopped being true.

### 3. The project is the only unit

Covered under gap 5. As long as the project is the only unit, Requel works well for describing a
product and poorly for driving the next change to it, which is what an agent is asked to do.

### 4. Formality cost, and the model-driven-development warning

The author worked on model-driven development and notes it never caught on for business
applications because of its overhead and constraints. LLMs remove some of the overhead but add
non-determinism, and the worry is that spec-anchored tools inherit both. Requel is the most
model-shaped of the four: typed entities, use cases with scenarios and steps, actor/system step
alternation (#455), and in 2.2 step actor roles (#468) and possibly modeling languages (#383).

Each of those is valuable for large, unclear problems. Together they make Requel expensive to use
for a small change, and an expensive tool stops being kept up to date, which is the end of a
living document. Mitigations:

- the light path in gap 8, and rendering stories in emit;
- keep #383's output export-only or optional unless a model clearly pays for itself, and keep any
  new modeling entities out of the default path;
- let AI do the formal work (import #503, reverse-engineering #509, step rewrites) so people edit
  the lighter shape.

### 5. Review volume

The article's strongest practical complaint is review overload: many verbose generated files that
are tedious to review, when the author would rather review code. Requel can recreate this in three
ways: assistant findings (the roundtable case study measured most open issues as lexical noise
before #268), AI import (#503) producing many candidates, and domain bundles (#515) adding goals,
use cases and questions in batches. Worth an explicit budget in each: cap candidates per import
section, show bundles as a summary before applying, and keep advisory findings out of default
views (as #268 started).

### 6. The narrative half of emit does not exist yet

`emit-ticket-format.md` splits a ticket into structural and narrative halves. The narrative half
(problem statement, blocking check, intentional behaviour, open questions) is exactly what an
agent most needs to pick the right approach, and it depends on an `EMIT` definition kind that
does not exist. Until it does, every emitted spec needs hand-written prose or a client-side prompt
(#508's `emit-ticket`).

### 7. Requel's own requirements are not in Requel

Requel's development process is itself spec-first: each ticket gets a plan in `doc/work/<release>/`,
and `doc/README.md` deliberately never retro-edits it. That is correct for a record of one ticket,
but it means the standing description of what Requel does is spread across issues, plans and
`architecture/` docs rather than kept in a Requel project. The #509 trial (a "Requel MCP" project)
is the first step. Keeping Requel's own requirements in Requel, and emitting the spec for each
ticket from it, is the cheapest way to find out which of the gaps above hurt most.

## Recommendations

Ordered so each step is useful on its own. Ticket numbers are where the work could be folded in
rather than filed separately; new tickets are only proposed where nothing fits.

| # | Change | Where | Rough size |
|---|---|---|---|
| 1 | Stable requirement IDs, shown in UI and every emit | New ticket, or the requirements-emit generator from the #383 comment | 3 |
| 2 | Requirements emit: stories with acceptance criteria, EARS phrasing, IDs | The #383 comment's proposed generator, after #468 | 2–3 |
| 3 | Render stories in the ticket emit | Fold into 2 | — |
| 4 | Scoped emit (by tag / IDs) | Report generator parameter; could fold into 2 | 2 |
| 5 | Steering / memory-bank generator (`AGENTS.md`-style) | New bundled generator | 2 |
| 6 | Agent-readiness review definition | Bundled policy definition | 1–2 |
| 7 | Delta emit since a baseline | Follow-on to #500 | 3 |
| 8 | `IMPLEMENTED_BY` / `VERIFIED_BY` links and the drift check | New ticket(s) after #509's findings; extends #497 | 5–8 |
| 9 | Acceptance criteria as structure on stories (or the "story → scenario" path) | Decide in #383 | 3–5 |
| 10 | Design / tasks layer and interface contracts | The #383 epic; `EMIT` kind from #258 | epic |
| 11 | Keep Requel's own requirements in a Requel project | Extend the #509 trial project | ongoing |

Items 1–6 are small and need no new model beyond the ID. Item 8 is what moves Requel from
spec-first to spec-anchored. Item 10 should wait for #383's research, and the article's MDD warning
is a good test for it: add a model only where it removes more work than it adds.

## Not covered

- Tools other than the three in the article. Others exist in the same space, but this review only
  compares what the article evaluated.
- Spec-as-source. Requel generating code is out of scope (#509), and the article gives no reason to
  change that.

## Related

- [living-document-model-gaps.md](living-document-model-gaps.md): the 2.0 epic (#267) that built
  provenance, references, the content read and emit.
- [entity-provenance-notes.md](entity-provenance-notes.md): the "Requel is authoritative" decision.
- [ai-per-type-assistants-epic.md](ai-per-type-assistants-epic.md): the definition kinds an `EMIT`
  kind would join.
- [emit-ticket-format.md](../../guides/emit-ticket-format.md): structural vs narrative emit.
- [22-release-plan.md](../2.2/22-release-plan.md): #383, #468, #496, #497, #500, #501, #503, #508,
  #509, #513.
