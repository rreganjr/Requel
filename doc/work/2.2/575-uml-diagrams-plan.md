# #575 — Modeling: UML diagrams from use cases (generator, REST and MCP)

https://github.com/rreganjr/Requel/issues/575

Branch `575-uml-diagrams` from `release/2.2`, PR to `release/2.2`. Size 3. First child of the
modeling epic #574, phase 1; the in-app view is #576.

## Summary

A server-side generator that draws a project's use cases as UML, in Mermaid and PlantUML text: a
use case diagram for the project, and an activity and a sequence diagram for a use case's
scenario. Served over REST, the gateway (so MCP and the CLI get it), with golden files that a Java
test and a frontend Mermaid parse both check. No model change.

## Review decisions (2026-12-09)

- **`mermaid` arrives now**, in `requel-angular`'s dependencies (#576 renders with it), with a
  vitest spec that parses the same golden files the Java tests compare against.

## Locked decisions

- **Routes follow the existing ones:** use cases are addressed by id under `/use-cases/{id}`, as
  `ProjectQueryController` already does. The MCP tool and CLI take a use case id or key (#542),
  since agents cite keys.
- **Any scenario, primary by default.** An optional `scenarioId` draws one of the use case's other
  scenarios; without it, the primary scenario.
- **The system participant is "System"**, and the diagram title carries the project and use case
  names. The use case diagram's boundary is the project's name.
- **A step that is itself a scenario** is drawn as one step naming that scenario (`ref` in a
  PlantUML sequence, a subroutine node in Mermaid), not expanded: expanding nested scenarios
  inline is a follow-on if it proves needed.
- **CLI too**: `requel diagram`, since every gateway read has a CLI command; no extra size.
- **PlantUML test dependency:** `net.sourceforge.plantuml:plantuml-mit`, test scope, to parse the
  output. The MIT build has the same syntax support and keeps the license question out.

## Contracts

- `DiagramDto(String type, String format, String title, String text)`: `type` is `usecases`,
  `activity` or `sequence`; `format` is `mermaid` or `plantuml`.
- REST (app): `GET /api/projects/{name}/diagrams/usecases?format=` and
  `GET /api/projects/{name}/use-cases/{useCaseId}/diagrams/{activity|sequence}?format=&scenarioId=`.
  Unknown type or format: 400; unknown use case or a scenario not on it: 404.
- Gateway: `QueryGateway.getDiagram(project, type, useCaseRef, scenarioId, format)`, where
  `useCaseRef` is an id or a key; `InProcessQueryGateway`, `GatewayQueryController`,
  `RestQueryGateway`.
- MCP: `getDiagram {projectName, type, useCase?, scenarioId?, format?}` (format defaults to
  `mermaid`). CLI: `requel diagram <project> usecases|activity|sequence [--use-case ID|KEY]
  [--scenario ID] [--format mermaid|plantuml]`.

## The drawing rules

- **Use case diagram:** an actor per primary actor and per actor a NAMED step names; a use case
  per use case, inside a boundary named for the project; primary actor → use case; a NAMED actor
  is a secondary actor (undirected line). Mermaid has no use case diagram, so a `flowchart LR`
  with stadium-shaped use cases stands in.
- **Activity:** the scenario's steps in order, start to end. When any step has a role, swimlanes
  by role (PlantUML `|lane|`; Mermaid prefixes the actor to the label). A step with no role is
  the primary actor's.
- **Sequence:** participants are the primary actor, System, then named actors in order of first
  appearance. A primary-actor (or unroled) step is primary → System; a SYSTEM step goes to the
  next step's named actor if the next step has one, back to the primary actor if it is last or
  the next step is the primary actor's, otherwise System → System; a NAMED step is
  named → System (a reply).
- **Escaping:** every label goes through a per-format escaper: quotes, brackets, `#`, `;` and
  `:` for PlantUML labels, and Mermaid's `#quot;`-style entities and line breaks.
- **Stable output:** element ids come from entity ids, order from the model's order, so the same
  project gives the same text (golden files).

## Steps

1. `DiagramDto`, `UmlDiagramService` (service-impl `query` package, read-only transaction) with
   the three diagrams and two writers (`MermaidWriter`, `PlantUmlWriter`) behind one small model
   of nodes and edges.
2. REST endpoints in `ProjectQueryController`; gateway method through the four gateway classes;
   `GatewayPolicyConfig` read allowlist if reads are listed there.
3. MCP `getDiagram` in `McpReadService` with its description; the stub gateway; CLI command.
4. Golden files in `modules/service-impl/src/test/resources/diagrams/` for a fixture use case with
   roles (Check out) and one without (Sign up), in both formats.
5. `requel-angular`: add `mermaid`; `diagram-golden.spec.ts` parses each golden `.mmd` with
   `mermaid.parse`.
6. Docs: a short "Diagrams" section in the MCP and CLI guides.

## Test plan

- **`UmlDiagramServiceTest`** (unit, fake model): the drawing rules above, one case each; label
  escaping (quotes, brackets, newline); a nested-scenario step; an empty use case list.
- **Golden files:** the generator's output for the fixtures equals the checked-in files; every
  `.puml` parses with PlantUML (`SourceStringReader`, no error image); every `.mmd` parses in the
  vitest spec.
- **`UmlDiagramIT`** (H2): a project from the Web Application domain, with Check out's steps
  given roles through `EditScenario`; the REST endpoints and `getDiagram` through the gateway
  return identical text; 400 and 404 cases; reading needs project read access like the other
  project queries.
- **MCP:** `McpReadServiceTest` for the tool's arguments; the catalog lockstep tests.

## Out of scope

- The in-app rendering (#576) and the goal graph (#577).
- Alternative and exception flows as branches in one diagram: Requel doesn't say where they
  attach (#383 report).

## Risks

- **Mermaid in jsdom.** `mermaid.parse` needs a DOM; vitest runs in jsdom here. If it still fails,
  the spec mocks only the renderer and keeps the parser, or runs in a node environment with
  `mermaid`'s parser-only entry.
- **Bundle size.** `mermaid` is large; this ticket only adds it as a dependency, imported by the
  spec, so the app bundle is untouched until #576 lazy-loads it.

## Acceptance criteria → where

| AC | Where |
|---|---|
| Roles give replies and calls to named actors; no roles give actor-to-system arrows only | `UmlDiagramServiceTest`, golden files |
| Every diagram parses: Mermaid in the frontend suite, PlantUML in Java | `diagram-golden.spec.ts`; the PlantUML golden test |
| MCP tool and REST return the same text | `UmlDiagramIT` |
