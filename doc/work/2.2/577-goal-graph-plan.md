# #577 Modeling: goal graph diagram — plan

https://github.com/rreganjr/Requel/issues/577

## Summary

Draw a project's goals and their relations as a graph:

- **Generator:** a `goals` diagram type in the #575 generator (Mermaid and PlantUML).
- **App, Goals list:** a Table / Graph toggle for the whole project (`?view=graph`).
- **App, goal editor:** a collapsible Graph section with the goal and its neighbours, depth 1–3.
- **REST, MCP and CLI:** the same, with `goal` and `depth` parameters.

## Locked decisions

- **Focus (Ron):** the Goals list's Graph view shows the whole project. The goal editor gets a
  collapsible Graph section that shows that goal and its neighbours.
- **Depth (Ron):** the API, MCP and CLI take `depth` 1–3, default 1 (directly related goals). The
  editor section has a 1 / 2 / 3 control. Neighbours follow relations both ways.
- **Layout: the goal a relation points to sits above.** "A Refines B" puts A beneath B, so a
  quality goal shows its refining goals beneath it (the AC). The same rule holds for Supports,
  Depends on, Obstructs and Measures.
  - Mermaid: `flowchart BT`, edge `from --> to`.
  - PlantUML: `from -up-> to`.
- **Labels:** each edge is labelled with the relation's label, lower case ("refines", "depends
  on").
- **Symmetric relations** (Conflicts, Duplicates): one undirected edge per pair, even if it is
  stored both ways.
- **Conflicts look different:** red and dashed, never colour alone.
  - Mermaid: `-. conflicts .-` plus a `linkStyle` for the colour.
  - PlantUML: `-[#D32F2F,dashed]-`.
- **Constraints:** a goal tagged `constraint` (the domains' convention, `DOMAINS.md`) is marked
  by shape and by a «constraint» line in its label, so it isn't shown by shape alone.
  - Mermaid: a hexagon.
  - PlantUML: `<<constraint>>`.
- **Focus goal:** highlighted with a thicker border. Its neighbours appear even when they're
  unrelated to each other.
- **Order is stable.** Goals sort by name, then id, and relations by (from, type, to), so the
  golden files don't churn.
- **Shared view toggle:** the Goals list reuses the #576 toggle. I'll pull it out of the Use Cases
  list into a small shared `app-list-view-toggle` that also keeps the `view` query parameter, so
  the two lists can't drift.

## Contracts

REST:

```
GET /api/projects/{name}/diagrams/goals?format=mermaid|plantuml&goal=<id>&depth=1..3
```

- 400 for an unknown format or a depth outside 1–3.
- 404 for no such project, or a goal that isn't in it.

Gateway, MCP and CLI:

- `getDiagram(project, type, useCase, scenarioId, goal, depth, format)` gains `goal` (id or key)
  and `depth`. `type` gains `goals`; `DIAGRAM_TYPES` and the tool description are updated.
- CLI: `requel diagram PROJECT goals [--goal ID|KEY] [--depth N]`.

Frontend:

- `DiagramService.goalGraph(project, format?, goalId?, depth?)`.
- `goal-graph.ts`, the editor section. Test ids: `goal-graph`, `goal-graph-toggle`,
  `goal-graph-depth`, `goal-graph-diagram`.
- `shared/list-view-toggle.ts`: `<app-list-view-toggle [options] [(value)] testid>`, which reads
  and writes `?view=`.
- Goals list test ids: `goal-list-view`, `goal-list-graph`.

## Steps

1. `UmlModel.GoalGraph`, with goal nodes (constraint, focus) and edges (type, symmetric).
2. `UmlDiagramService.goalGraph(project, focus, depth, format)`:
   - collect the goals (or the neighbourhood, breadth-first over relations both ways to `depth`);
   - read the `constraint` tag;
   - dedupe symmetric pairs.
3. `MermaidWriter.goals` and `PlantUmlWriter.goals`, with escaping through `DiagramText`.
4. `ProjectQueryController` endpoint, and the gateway, REST client, MCP and CLI updates.
5. Tests:
   - `UmlDiagramServiceTest` cases (refines beneath, conflicts styled, constraint marked,
     neighbourhood at depth 1 and 2, symmetric dedupe, a bad depth).
   - Golden files `goals.mmd` and `goals.puml`, parsed by the Mermaid golden spec and rendered by
     the PlantUML test as in #575.
   - Controller IT including 404 and 400.
   - Gateway, MCP and CLI tests.
   - An IT against the Web Application domain checking that a quality goal has refining goals
     below it.
6. Frontend:
   - `DiagramService.goalGraph` and specs.
   - `app-list-view-toggle` plus its spec; refactor the Use Cases list onto it (its specs and
     e2e stay green).
   - Goals list Graph view.
   - Goal editor Graph section and spec.
7. e2e `goal-graph-577.e2e.ts`:
   - Build goals over the API: A refines B, C conflicts with A, a constraint-tagged goal.
   - List Graph view shows an SVG with all three.
   - Editor section on A at depth 1 shows A, B and C. At depth 2, a goal two hops away appears.
8. Docs:
   - Guide: the Goals list's Graph view and the editor section.
   - Integrations page: `goals` for `getDiagram` and the CLI.

## Test plan

- `mvn clean verify` (backend changed).
- Frontend: typecheck, lint, the full unit suite, and the #576 bundle check.
- e2e locally on a fresh MySQL: `goal-graph-577`, `goals`, `diagrams-576`, `use-cases`.
- Look at both themes in screenshots.

## Out of scope

- KAOS or i* notation (deferred in the #383 report).
- Clicking a node to open the goal (strict security mode turns off click handlers).
- Pan and zoom.

## Risks

- **Size:** the Web Application domain has dozens of goals, so the whole-project graph is wide.
  Bottom-to-top layout and the editor's focus view keep it usable. If it's unreadable, the list
  view could start limited to goals with relations.
- **Mermaid `linkStyle` indexes edges by order:** the writer counts edges as it writes them.
  Covered by the golden file.
- **Gateway signature change:** every caller and test of `getDiagram` changes in one commit.
  There is no other external API to keep compatible.

## AC mapping

| AC | Covered by |
|---|---|
| Web Application quality goals show refining goals beneath them | layout rule plus the domain IT plus the e2e |
| Conflicts visibly different | dashed red edge, golden files plus a unit test |
