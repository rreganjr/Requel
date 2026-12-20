# #585 Modeling: C4 views in the app and Structurizr DSL export — plan

https://github.com/rreganjr/Requel/issues/585

## Summary

Draws the solution model (#582, #583) as C4 system context and container views, in the app and
over the API, with Structurizr's Java libraries, and adds a built-in **Structurizr DSL** report
generator. Structurizr's inspections run over the same workspace and their findings show beside
the views without blocking anything. The Requel sample project gets the spike's model, so the
views can be compared with the spike's (#383).

## Locked decisions

### At review (Ron)

- **DSL export** is a built-in report generator in XSLT over the project export, as the ticket
  says. Structurizr's Java libraries parse DSL but don't write it. A test parses the report's
  output with Structurizr's own parser and checks that it holds the same elements and
  relationships as the in-process workspace the views come from, so the two mappings can't drift.
- **Sample:** `doc/samples/Requel.xml` gains the spike's model: the Requel and Email systems, the
  four containers, and the relationships (citing the two use cases), with the spike's
  technologies.
- **Inspections:** only the findings Requel lets you fix are shown: missing descriptions and
  technologies, and elements in no view. Structurizr's documentation, decisions, workspace-scope
  and tooling inspections are dropped, because Requel has no place for any of them.

### The mapping (my calls)

- One Structurizr workspace per project, named for it, built in-process by a new
  `C4WorkspaceBuilder` in `service-impl` (beside `UmlDiagramService`).
- `SYSTEM` → software system (tagged `External` when external), `CONTAINER` → container,
  `COMPONENT` → component. A `MODULE` folds into its component: a relationship at a module is
  drawn at its component.
- People are the actors that have at least one relationship; an actor with none is left out.
- Every element and relationship carries a `requel.key` property (its #542 key). A relationship's
  description is its own description, else its use case names. Technology maps to technology.
- Relationships between nested elements' parents are implied by Structurizr's
  `CreateImpliedRelationshipsUnlessAnyRelationshipExistsStrategy`, so a context view shows
  container-level arrows at system level, as the spike did.
- **Views:** for each system that isn't external, a system context view, plus a container view
  when it has containers. Each view includes `*` with auto layout left to right. The spike's styles
  are kept: person shape, `Database` cylinder (from a container whose technology names a
  database: MySQL, PostgreSQL, Oracle, SQL Server, H2, SQLite, MongoDB, Redis), and `External`
  grey.
- **Formats:** Mermaid (`MermaidDiagramExporter`) for the app; PlantUML
  (`StructurizrPlantUMLExporter`) and C4-PlantUML (`C4PlantUMLExporter`) for download.
- **Dependencies:** `structurizr-core`, `structurizr-export` and `structurizr-inspection` 6.2.4
  (Apache 2.0) in `service-impl`; `structurizr-dsl` 6.2.4 test-scoped in `requel-app` for the
  parser check.

### Reads

- `GET /api/projects/{name}/diagrams/c4?system={id|key}&view=context|container&format=mermaid|plantuml|c4plantuml`
  returns a `DiagramDto` (types `context` / `container`). 404 when the system isn't the
  project's, or has no containers for a container view; 400 for an unknown view or format.
- `GET /api/projects/{name}/diagrams/c4/views` lists the views there are (system, view, title),
  so the app knows what to offer.
- `GET /api/projects/{name}/diagrams/c4/findings` returns the inspection findings: severity,
  message, and the element or relationship it is about, as an entity reference.
- The gateway's `getDiagram` (MCP, CLI) gains the types `context` and `container`, a `system`
  argument and the `c4plantuml` format; the description says so.

### The DSL report

- `BuiltinReportGenerators.STRUCTURIZR_DSL` ("Structurizr DSL", `xslt/project2structurizr-dsl.xslt`),
  added to existing projects by the existing upgrader. It writes `!identifiers hierarchical`, the
  model with `requel.key` properties, the same views and styles, and quotes names safely. With no
  model, the DSL says so in a comment and still parses.

### UI

- The **Model** page gains a **Views** section under the tree: a picker of the views there are, the
  shared `app-diagram` component showing the Mermaid, PlantUML and C4-PlantUML downloads, and a
  **Findings** list beside it. Each finding links to its element or relationship editor.
- A **system's** element page shows its own two views in the same component.
- With no model there is no Views section; the empty state stays as it is.

## Step-by-step

1. Dependencies; `C4WorkspaceBuilder` (mapping, implied relationships, views, styles) with unit
   tests.
2. `C4DiagramService`: export a view in each format; run `DefaultInspector`, filter it, and map
   each finding to an entity reference.
3. REST endpoints; gateway `getDiagram` types, descriptions and MCP schema.
4. The DSL XSLT, the builtin and its upgrade path; the parser-and-equivalence test.
5. `doc/samples/Requel.xml` model; a test that the sample gives the spike's two views (the same
   people, systems, containers and arrows).
6. UI: the Views section on the Model page, the system page's views, the findings list; specs.
7. Docs: SOLUTION_ELEMENTS.md "C4 views and the DSL", REPORTS guide line, MCP guide line.

## Test plan

- **Unit:** the builder (each kind, module folding, people only with relationships, external
  tag, implied relationships, `requel.key` everywhere, views per system); the exports in each
  format; the inspection filter; the XSLT's escaping.
- **IT:** the endpoints (formats, 400/403/404); `getDiagram` over the gateway; the DSL report of
  a project with a model, parsed by `StructurizrDslParser`, with the same elements and
  relationships as the builder's workspace; the sample project's two views against the spike's
  (people, systems, containers, arrows); the upgrader adds the new builtin to an existing project.
- **Angular:** the Views section (picker, download, findings links), the system page's views, a11y.
- **e2e** (`c4-585.e2e.ts`): a project with a small model shows its context and container views
  on the Model page and downloads C4-PlantUML.

## Out of scope

- Component views, landscape, dynamic and deployment views; importing DSL; documentation and
  decisions (arc42, ADRs); Structurizr's hosted products.
- Solution elements in traceability (#586).

## Risks

- **Mermaid from Structurizr** is a flowchart with HTML labels; the shared component's Mermaid
  settings must allow those labels. If they can't safely be allowed, the fallback is
  plain-label nodes.
- **Two mappings** (Java and XSLT): the equivalence test is the guard.
- **Size:** three formats, two views, inspections, a report and a sample is a full 3. If it runs
  over, the system page's views can be dropped (the Model page shows the same views).

## AC mapping

| AC | Where |
|---|---|
| The DSL export validates with Structurizr's own parser | DSL report IT (parser plus equivalence) |
| The sample project gives the same two views as the spike | Sample IT; Requel.xml model |
