# #588 Modeling: design and tasks report generator — plan

https://github.com/rreganjr/Requel/issues/588

## Summary

Two built-in report generators that turn the C4 model and the requirements into the other two
files spec-driven agents read (Kiro, GitHub Spec Kit). With #578's `requirements.md`, Requel then
emits all three.

- `design.md`: the context and container views as Mermaid, each container with its technology,
  responsibility and the use cases it realizes, and the project's constraints.
- `tasks.md`: one task per realized use case per container. Containers come in dependency order,
  and every task cites the use case's key and the container's key.

Size 3. The C4 views (#585) it depends on are merged.

## Locked decisions

### At review (Ron)

- **Diagrams:** Mermaid flowcharts, the same approach as the app's views. See "How the diagrams
  are drawn" below.
- **Constraints:** one `## Constraints` section listing every goal tagged `constraint`, with its
  key, as #578's requirements and #579's AGENTS generators do.
- **Dependencies:** tasks in dependency order, plus a "Depends on" line naming the tasks the
  container needs first.
- **Task syntax:** Spec Kit IDs, `- [ ] T001 …`, with sub-bullets citing the keys.

### My calls

- **Two generators**, not one with a part parameter. A generator renders one file, and every
  other built-in is one file:
  - `design-md`, named "design", `xslt/project2design-md.xslt`;
  - `tasks-md`, named "tasks", `xslt/project2tasks-md.xslt`.

  The names are lower case because a run downloads as `<name>.md`, and Kiro and Spec Kit read
  `design.md` and `tasks.md` (AGENTS is named for the same reason).

  Both are XSLT 1.0 over the export XML, media type `text/markdown`. The existing upgrader adds
  them to older projects.
- **What builds a use case.** A container *realizes* a use case when it, or an element below it,
  is an end of a relationship citing that use case. A component or module rolls up to its
  container, as #586's traceability does.
  - Containers of systems the project builds are what get tasks.
  - A system with no containers gets tasks itself, so a context-level model still produces tasks.
  - External systems never get tasks.
- **A realized use case** is one some container (or container-less system) realizes. The AC's
  "every realized use case appears in a task" holds by construction, and a test checks it on the
  output.
- **Order:**
  - containers in dependency order: a container another calls comes first (callee before caller,
    from container-to-container relationships);
  - on a cycle (none ready), the first remaining container by name, and the order goes on;
  - within a container, its use cases in name order;
  - task numbers T001, T002, … across the file.
- **"Depends on":** task (use case U, container C) depends on the tasks for U in each container C
  calls that also realizes U. When there are none, the line is left out. So an agent sees which
  steps of one use case must land first.
- **Use cases with no container** are listed at the end of `tasks.md` under "Not in the model yet",
  with their keys. They are not tasks: an agent should know they're missing.
- **External systems** get a short list of their own at the end of `design.md`.
- **Keys:** each task cites the use case's key and the container's key. An entity with no key (a
  project from before #542) is cited by name, as the other generators do. Exports since #542 always
  carry keys.
- **No model:** each file says so in one line ("No solution model yet: add systems and containers
  on the Model page.") and still renders the header and constraints.
- **Stable output:** an unchanged project renders byte-identically, as the other generators do.

## How the diagrams are drawn

The app's C4 views (#585) already use Mermaid. Structurizr's Mermaid exporter draws the C4 model
as a Mermaid **flowchart**:
- each person, system and container is a box labelled with its name, `[Container: tech]` and
  description;
- a system's boundary is a `subgraph`;
- relationships are dashed arrows labelled with description and technology.

Mermaid also has a separate, experimental C4 syntax (`C4Context`, `Container(...)`). Requel
doesn't use it, and this generator won't either.

`design.md` draws the same views in the same flowchart style. It is written in XSLT, because
generators are XSLT, and it uses plain `<br/>` labels rather than the exporter's inline-styled
`<div>`s, which a Markdown viewer's sanitizer may strip.

```mermaid
graph LR
  e1(["Project User<br/>[Person]"])
  subgraph s1 ["Requel"]
    e3["Web application<br/>[Container: Angular]<br/>The screens project users work in."]
    e6[("Database<br/>[Container: MySQL]<br/>Projects, requirements, …")]
  end
  e2["Email<br/>[Software System]"]:::external
  e1 -. "Creates projects…<br/>[HTTPS]" .-> e3
  classDef external fill:#eeeeee,stroke:#999999
```

The shapes:
- people are stadiums;
- a container whose technology names a database is a cylinder, as #585 tags `Database`;
- external systems are grey;
- quotes in labels become `#quot;`.

The context view folds containers into their system and drops self-loops, as #585's implied
relationships do.

## Shapes

The full contract, with examples from the golden files, is `doc/guides/emit-design-format.md`.

`design.md`:
- header and project description;
- for each built system, in name order: `## <key> <name>`, its description,
  `### System context` (Mermaid), `### Containers` (Mermaid), then `#### <key> <name>` for each
  container with "Technology:", its description, "Realizes:", "Uses:" and "Used by:";
- a system with no containers lists "Realizes:" under its context view;
- `## External systems`, then `## Constraints`.

`tasks.md`:

```markdown
# Tasks: Requel

Generated by Requel from project version 3f1c9a0d2b7e. Each task cites the use case it implements and the container it is built in. Tasks come in dependency order; check one off when it is done.

## SE-000006 Database (MySQL)

- [ ] T001 Implement UC-000001 A user creates a new project in SE-000006 Database

## SE-000004 API (Java, Spring Boot)

- [ ] T004 Implement UC-000001 A user creates a new project in SE-000004 API
  - Depends on: T001, T003

## Not in the model yet

No container realizes these use cases yet:

- UC-000009 A user exports a project
```

Each task line cites both keys itself, so a sub-bullet is needed only for "Depends on".

## Step-by-step

1. `project2design-md.xslt` and `project2tasks-md.xslt`, sharing nothing at run time: generators
   are standalone. The key, label and roll-up templates are repeated in each.
2. Register both in `BuiltinReportGenerators.ALL`, the MCP `BUILTIN_REPORTS`,
   `QueryDescriptions`' generator lists, and `GenerateReportCommandImpl`'s extension mapping (`.md`
   already).
3. Docs: `doc/guides/emit-design-format.md` (both files, the rules above); the generator tables in
   `emit-ticket-format.md` and `INSTALL.md`; a line in `SOLUTION_ELEMENTS.md`.

## Test plan

- **`Project2DesignXsltTest` and `Project2TasksXsltTest`** (unit, XSLTC, as the other generator
  tests):
  - **AC: golden files on the spike's model.** `emit/design-fixture.xml` is the sample's actors,
    two use cases and the #383 spike's model, with keys and one goal tagged `constraint`. Golden
    files `emit/design-fixture.golden.md` and `emit/tasks-fixture.golden.md`. Each renders the
    same bytes twice.
  - **AC: every task cites a key, and every realized use case appears.** The test reads the
    fixture's relationships, works out the realized use cases, and checks each against the task
    lines.
  - **A small dependency fixture:**
    - three containers in a chain give callee-first order and Depends on;
    - a cycle falls back to name order;
    - a component's relationship rolls up to its container;
    - a system with no containers gets its own tasks;
    - an external system gets none;
    - an uncited use case lands in "Not in the model yet".
  - **Diagrams:** the context view folds containers into the system; quotes are escaped; a
    database is a cylinder; an external system is grey.
  - **No model:** the one-line note, and the constraints still listed.
  - **Each generator declares `text/markdown`.**
- **`ReportGenerationIT`'s bundled lists** and any other test that enumerates the built-ins gain
  the two keys.

## Out of scope

- Writing the three files to a repository or an agent's workspace. They are reports, downloaded or
  read over MCP.
- Sequence diagrams in `design.md` (the use-case sequence diagrams exist separately as UML views).
- Task estimates, or splitting a task below use case × container.

## Risks

- **XSLT 1.0 topological sort.** It is done with a recursive template over a string of ids, which
  is fine for the handful of containers a model has. A cycle can't loop forever: each step emits
  at least one container.
- **Mermaid label escaping.** Labels are quoted, `"` becomes `#quot;`, and line breaks become
  spaces. The golden files pin it.

## AC mapping

| AC | Where |
|---|---|
| Golden-file tests on the spike's model | `Project2DesignXsltTest`, `Project2TasksXsltTest` with `emit/design-fixture.xml` |
| Every task cites at least one requirement key | Task lines cite the use case and container keys; checked over the fixture |
| Every realized use case appears in a task | Realized set worked out from the fixture's relationships; checked against the tasks |
