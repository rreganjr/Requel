# #383 — Research modeling languages and plan the modeling epic

https://github.com/rreganjr/Requel/issues/383

Research, not product code. Size 5 (re-estimated from 3 at review). Delivered as documentation
and one maintainer script, so it goes straight onto `release/2.2` with no PR
(`doc/guides/RELEASE_PROCESS.md`, "Commits that skip the PR").

## Summary

Decide which models Requel supports and how, prove the two most likely paths with spikes, and
end with a phased modeling epic filed on `v2.2`. The deliverables are a research report, the
epic's draft, and a script that files the epic and its children from that draft.

## Review decisions (2026-12-08)

- **The epic goes on `v2.2`**, as the ticket says, on the Requel 2.2 board. 2.2 grows by its
  points before it can ship; the report gives each child an estimate so that cost is visible.
- **The Structurizr spike runs in my workspace**, which has no Docker: Requel on a fresh
  database, a project read through Requel's API, C4 DSL written from it, then validated and
  exported with Structurizr's Java tooling. If `structurizr-mcp` builds from source here, it is
  used for the validate and export calls instead, so the spike exercises the MCP surface.
- **Re-estimated from 3 to 5**: about twenty candidates, two spikes, a phased epic and the
  filing.

## What has changed since the ticket was written

The ticket (2026-10-06) and its comments predate several 2.2 tickets that now cover parts of it.
The report treats these as done and says what is left:

| Ticket | What it shipped | Effect on #383 |
|---|---|---|
| #468 | A step's actor as a role | Scenario steps now say who acts, the input the EARS mapping and sequence diagrams needed |
| #542 | Stable requirement IDs | Model elements and tasks can cite requirements by key |
| #496 | Gherkin export (built-in generator) | The Gherkin/BDD candidate has shipped as an export |
| #512 | ReqIF export | Requirements interchange has shipped |
| #501 | Review and approval status | Approval can gate what a model or spec includes |
| #511 | Draft requirements from a rough idea with AI | The propose/review/accept pattern a model-drafting assistant would reuse |
| #275 | Ticket (Markdown) generator | Most of a spec-driven `requirements.md` |

## Method

1. **Catalog.** For each candidate in the ticket: purpose; the Requel entities that feed it; the
   text or as-code format; tooling and license; MCP server or API; and a **support / defer /
   reject** call with its reason. Shipped candidates (Gherkin, ReqIF) get a short entry pointing
   at their ticket.
2. **Map.** For each supported candidate: what derives from existing entities, what needs new
   entities, and what needs user input requirements can't supply. One table per model, Requel
   entity → model element.
3. **Spike 1, C4 with Structurizr** (below).
4. **Spike 2, UML from a use case** (below).
5. **Decide** the integration approach, the UI rendering approach, and the open questions the
   two issue comments raise (listed below), each with its reason.
6. **Draft the epic**: phased children, each one PR, with acceptance criteria and an estimate,
   and the light-path test from the second comment applied to each.
7. **Sign-off** on the draft before anything is filed.
8. **File** with `scripts/create-modeling-epic.sh` (you run it), which slices the epic and its
   children from the draft, as `scripts/create-delete-project-epic.sh` did for #239.

## Spike 1: C4 with Structurizr

- **Subject:** `doc/samples/Requel.xml`, Requel's own requirements, imported into a fresh
  Requel. It is small (4 actors, 10 goals, 2 use cases), which suits a system context and
  container view.
- **Steps:** read the project through Requel's API (the same data the MCP tools return); write
  a Structurizr DSL workspace with a system context view and a container view; validate it; export
  the views to Mermaid and PlantUML.
- **Record:** which DSL elements came straight from Requel (people from actors, relationships from
  use cases), which had to be invented (software systems, containers, technologies), and what
  failed or needed workarounds. The DSL and the exported sources go in the report.
- **The MCP angle:** whether Structurizr's MCP calls (validate, parse, export) are enough for an
  agent holding both MCP servers, and what Requel's MCP would need to expose to make that easy
  (for example a single "project as model input" read).

## Spike 2: UML from a use case

- **Subject:** a project built from the Web Application domain (#518) by answering accounts with
  email and password and payments with a hosted checkout. That gives several use cases with
  scenarios and steps that carry actor roles (#468).
- **Steps:** generate a use case diagram for the project, and an activity diagram and a sequence
  diagram for *Check out* and *Sign up*, in PlantUML and Mermaid, by a throwaway script over the
  project export. Render each to confirm it parses.
- **Record:** where the scenario steps are too loose for a useful diagram (free text with no
  message, no system response, no alternate flows), and what a generator would need from the
  model to do better.

## Questions the report must answer

From the ticket and its two comments:

- **Integration approach:** native model entities, export-only generation, round-trip with an
  external tool over MCP, or a mix. Cover traceability back to goals, use cases and steps;
  whether model elements are annotatable (`AnnotatableTypeRegistry`); the impact on
  `project.xsd` and import/export; and where AI assistants fit.
- **UI rendering:** inline Mermaid or PlantUML, embedded Structurizr views, or linking out.
- **Design and tasks:** solution-side entities linked to goals and use cases, or an `EMIT`
  assistant kind that drafts `design.md` / `tasks.md` with Requel holding only trace links.
- **Acceptance criteria:** ordered, annotatable criteria on stories, or scenarios as the home of
  criteria with "create a scenario for this story" as the path.
- **Interface contracts:** OpenAPI / AsyncAPI from a use case's system steps.
- **Requirements spec output:** an EARS-phrased `requirements.md` generator (now unblocked by
  #468 and #542), and whether steering / memory-bank output is a bundled generator here or its
  own ticket.
- **Light path:** each proposed model is added only where it removes more work than it adds, and
  stays out of the default path.

## Deliverables

- `doc/work/2.2/383-modeling-languages-research.md`: the catalog, the mappings, both spikes with
  their actual DSL and diagram sources, the decisions, a recommended shortlist with reasons, and
  what is explicitly not supported.
- `doc/work/2.2/383-modeling-epic.md`: the epic and its children, separated by `---`, in the
  issue-body house style.
- `scripts/create-modeling-epic.sh`: creates the epic and its children on `v2.2`, links each child
  as a sub-issue, adds them to the Requel 2.2 board, and sets each child's initial Story Points.
  `DRY_RUN=1` prints without creating; it refuses to run twice unless `FORCE=1`.
- The release plan gets a "Modeling epic" section listing the children once they are filed.

## Out of scope

As the ticket says: no model support, generators or UI; no paid or hosted Structurizr product; no
code generation from models. The spikes' scripts are throwaway and are not committed; their
outputs are, inside the report.

## Risks

- **Structurizr tooling may not install here.** The workspace reaches Maven Central and GitHub;
  if neither the CLI nor the libraries resolve, the DSL is checked against the published grammar
  by hand and the report says so.
- **Rendering checks need a renderer.** Mermaid can be parsed with its npm package; PlantUML needs
  its jar (and Graphviz for some diagrams). If one can't run here, the report marks those sources
  as unrendered.
- **The epic adds to 2.2.** That's the decided trade-off; each child's estimate is in the draft so
  the total is visible before filing.

## Acceptance criteria → where

| AC | Where |
|---|---|
| The report covers every candidate, or says why one was dropped, with a support / defer / reject call | Report, catalog |
| Each supported model has a mapping from Requel entities and names the new entities it needs | Report, mappings |
| Both spikes are written up with their actual outputs | Report, spikes 1 and 2 |
| The integration approach and the UI rendering approach are decided, with reasons | Report, decisions |
| An epic with phased child issues exists in `v2.2`, each small enough for one PR | `383-modeling-epic.md`, filed by `create-modeling-epic.sh` |
