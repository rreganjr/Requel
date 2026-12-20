<!--
  #383: the modeling epic and its children, one issue body per block. Blocks are separated by a
  line holding only "---"; each starts with "# <issue title>". scripts/create-modeling-epic.sh
  files them: block 1 is the epic, the rest are its sub-issues in order, and each child's
  "Size N." note is its initial Story Points.
-->
# [Epic] Modeling: diagrams from requirements, a C4 solution side, and AI-drafted design

From the #383 research (`doc/work/2.2/383-modeling-languages-research.md`). Requel holds the
problem side of a system (actors, goals, use cases with role-carrying steps, glossary) but nothing
of the solution side. This epic shows the problem side as diagrams and agent-ready specs, adds a
small C4 solution side, and puts AI drafting on top.

## Phases

Each phase is useful on its own, and nothing here changes the default path: a project that uses
none of it behaves as today.

1. **Derive and show** (no model change): UML use case, activity and sequence diagrams and a goal
   graph, rendered in the app with Mermaid and downloadable as PlantUML; an EARS requirements
   generator and an agent-context (steering) generator; a lean MCP read for agents; roles in the
   Web Application domain.
2. **Solution side:** one keyed, annotatable, approvable entity, the *solution element*, with a
   kind (system, container, component, module) and a parent, related to actors and to each other,
   with links to the use cases it realizes; editing in the app; C4 views and a Structurizr DSL
   export; traceability gaps.
3. **AI:** propose a C4 model from the requirements (the #511 propose / review / accept flow), and
   a design and tasks generator that cites requirement keys.

## Decisions (from the report)

- A mix: derive where Requel has the material; native entities only for the solution side; DSL is
  an export, not a round trip.
- One generic solution element with a fixed `kind` and a parent, not a class per C4 level: what
  Requel does with them (realize use cases, annotations, approval, relationships, traceability)
  is the same at every level, and the levels are notation (C4, UML, arc42 name them differently).
  Level rules (a container sits in a system; only a system is external) are validation, not
  types. Code-level kinds (classes) are left to be derived from code, not edited in Requel.
- Mermaid renders in the app; PlantUML is a download; no embedded Structurizr server.
- Acceptance criteria live on scenarios ("create a scenario for this story"), not as new structure
  on stories.
- Deferred: arc42 and ADRs, UML class / ER, OpenAPI, KAOS notation, SysML v2. Rejected: ArchiMate,
  iStar 2.0 / GRL, BPMN, DMN, state machines, AsyncAPI, D2.

## Children

The sub-issues, in order (sizes total 46):

1. Modeling: UML diagrams from use cases (generator, REST and MCP) (3)
2. Modeling: show UML diagrams in the app with Mermaid (3)
3. Modeling: goal graph diagram (2)
4. Modeling: requirements spec (EARS) report generator (3)
5. Modeling: agent context (steering) report generator (2)
6. Modeling: lean project model read for agents over MCP (3)
7. Domains: Web Application domain v2 with step roles (2)
8. Modeling: solution elements (systems, containers, components) as entities (5)
9. Modeling: relationships between actors and solution elements (5)
10. Modeling: edit solution elements and relationships in the app (5)
11. Modeling: C4 views in the app and Structurizr DSL export (3)
12. Modeling: solution elements in traceability (2)
13. Modeling: propose a C4 model from the requirements with AI (5)
14. Modeling: design and tasks report generator (3)

---
# Modeling: UML diagrams from use cases (generator, REST and MCP)

## Summary

Generate UML use case, activity and sequence diagrams from a project's use cases, as Mermaid and
PlantUML text, on the server. Phase 1 of the modeling epic; the in-app view is the next child.

## Work

- A diagram service in `service-impl`: for a project, a use case diagram (actors, use cases,
  primary actor; a NAMED step role adds a secondary actor); for a use case, an activity diagram
  of its primary scenario (swimlanes from step roles) and a sequence diagram (an actor step is a
  message to the system; a SYSTEM step goes to the next step's actor, or back to the primary
  actor at the end; a NAMED step answers the system).
- Steps with no role keep their wording and are drawn as the primary actor's.
- Both formats: Mermaid (a flowchart stands in for the use case diagram, which Mermaid lacks) and
  PlantUML.
- `GET /api/projects/{name}/diagrams/usecases` and `/api/projects/{name}/usecases/{key}/diagrams/{activity|sequence}`
  with `?format=mermaid|plantuml`; an MCP tool `getDiagram` with the same choices.
- Labels are escaped for each format (quotes, brackets, newlines).

## Acceptance criteria

- A use case whose steps have roles gives a sequence diagram with replies from the system and
  calls to named actors; one without roles gives actor-to-system arrows only.
- Every generated diagram parses: Mermaid with its parser in the frontend test suite, PlantUML in
  a Java test.
- The MCP tool and the REST endpoints return the same text.

## Notes

Size 3. The #383 spike's generator is the starting point. No model change.

---
# Modeling: show UML diagrams in the app with Mermaid

## Summary

Show the UML diagrams in the app: a Diagrams section on the use case editor (activity, sequence)
and a use case diagram on the project's Use cases page, rendered with Mermaid in the browser.

## Work

- Add the `mermaid` package; a shared `app-diagram` component that takes Mermaid text, renders it
  lazily (the library loads on first use, not in the main bundle), and shows the source on
  request.
- Use case editor: a collapsible Diagrams section with Activity and Sequence tabs.
- Use cases list: a "Diagram" toggle that shows the project's use case diagram.
- A "Download PlantUML" link beside each.
- Rendering errors show the message and the source, not a blank box.

## Acceptance criteria

- The diagrams render for a use case with roles and one without.
- The main bundle size does not grow by the Mermaid library (lazy chunk).
- Unit tests for the component; an e2e that opens a use case's Diagrams section and sees an SVG.

## Notes

Size 3. Depends on the UML diagram generator child.

---
# Modeling: goal graph diagram

## Summary

Draw a project's goals and their relations (Refines, Supports, Conflicts and the rest) as a goal
graph, in the app and over MCP.

## Work

- Extend the diagram service with a goal graph: one node per goal (constraints marked), one edge
  per relation, labelled with its type; conflicts drawn distinctly.
- Goals page: a "Graph" toggle using the shared diagram component; MCP `getDiagram` gains `goals`.
- Large projects: the graph can be limited to a goal and its neighbours.

## Acceptance criteria

- The Web Application domain's quality goals show their refining goals beneath them.
- A Conflicts relation is visibly different from the others.

## Notes

Size 2. Depends on the two children above. Not KAOS notation, which the report defers.

---
# Modeling: requirements spec (EARS) report generator

## Summary

A built-in report generator that emits a `requirements.md` in the shape spec-driven tools (Kiro,
GitHub Spec Kit) expect: user stories with acceptance criteria in EARS phrasing, each citing its
key.

## Work

- An XSLT generator beside the Ticket (Markdown) one, registered as a built-in.
- Each story is rendered (today they are only counted), with the scenarios that realize it as its
  acceptance criteria.
- EARS from step roles (#468): a PreCondition step → `WHILE <state>`; an actor step → `WHEN
  <actor> <action>`; a SYSTEM step → `THE SYSTEM SHALL <action>`; an Exception scenario → `IF
  <trigger> THEN THE SYSTEM SHALL …`. A step without a role is quoted as written.
- Use cases with no story are rendered too, as requirements of their own.
- Every requirement cites its key (#542); constraint goals become a "Constraints" section.
- An action on a story, "Create a scenario for this story", so criteria have a place to go.

## Acceptance criteria

- Byte-stable output for the same project (a golden-file test).
- The Web Application domain's Check out (with roles) renders WHEN / SHALL criteria.
- The new story action creates a scenario linked to the story's use case and opens it.

## Notes

Size 3. From the #383 comment and `doc/work/backlog/SDD-review.md` (recommendations 2 and 3, and
the acceptance-criteria decision).

---
# Modeling: agent context (steering) report generator

## Summary

A built-in generator for agent context: an `AGENTS.md`-style file (Kiro steering, Spec Kit
constitution) holding what every agent session should know about the project.

## Work

- An XSLT generator: the project's purpose, actors and what they do, constraint goals as rules,
  the glossary, and the keys an agent should cite, in that order.
- Short by design: names and one-line descriptions, no scenarios.
- A note at the top that the file is generated from Requel, with the project name and date.

## Acceptance criteria

- Golden-file test; the output for the Web Application domain fits on one screen per section.

## Notes

Size 2. `doc/work/backlog/SDD-review.md`, recommendation 5.

---
# Modeling: lean project model read for agents over MCP

## Summary

A compact MCP read of a project for agents that build models from it, and stricter argument
checking on every MCP tool.

## Work

- An MCP tool `getProjectModel` (and REST equivalent): every entity with its key, name, text,
  tags and relations by key and name (not by id), steps with their roles, and none of the NLP
  assistant's parse notes. Paged or limited by type when large.
- The #383 spike found that a tool called with argument names not in its schema failed with a
  `NullPointerException` message ("Cannot invoke Object.hashCode() because key is null") instead
  of an invalid-parameters error. Reject unknown arguments with the list of valid ones, for every
  tool.

## Acceptance criteria

- `getProjectModel` on the Web Shop project used in the spike is under a quarter the size of
  `getProjectContent`, and names every related entity.
- An unknown argument on any tool returns JSON-RPC invalid params naming it (a lockstep test over
  the catalog).

## Notes

Size 3.

---
# Domains: Web Application domain v2 with step roles

## Summary

Version 2 of the bundled Web Application domain: steps with actor roles (#468) and the system's
responses, so the domain's use cases draw useful sequence diagrams and EARS criteria.

## Work

- Rewrite each scenario's steps with roles: PRIMARY_ACTOR steps, SYSTEM responses, NAMED steps
  for the Identity Provider and the Payment Provider.
- Add the system responses the version 1 steps leave out (for example "sends a confirmation link",
  "records the order").
- Domain file version 2. The format already carries a step's role: domain files use the project
  schema's `step`, with its `actorRole` attribute and `actorRef`. Check that the loader and the
  bundle copier (#515) keep both; fix them here if not.
- Update `WebApplicationDomainIT` for the new steps.

## Acceptance criteria

- The domain validates and replaces version 1 at startup; projects on version 1 are offered the
  update (#516).
- Check out's sequence diagram shows the Payment Provider.

## Notes

Size 2. Depends on nothing in this epic, but pays off with the diagram children.

---
# Modeling: solution elements (systems, containers, components) as entities

## Summary

The solution side of a project as one entity, the *solution element*: a software system, a
container, a component or a module, told apart by a fixed `kind` and arranged in a tree by a
parent link. Requel's traceability, annotations and approval treat every level alike; the kind
is what C4 and UML exports map to their own level names.

## Work

- Domain and JPA: `SolutionElement` with name, text, `kind` (`SYSTEM`, `CONTAINER`, `COMPONENT`,
  `MODULE`), an optional parent element, technology, and an external flag; in a project, with a
  key (`SE-`), approval status (#501), tags and provenance.
- The level rules as validation on the commands: a `CONTAINER` sits in a `SYSTEM`, a `COMPONENT`
  in a `CONTAINER`, a `MODULE` in a `COMPONENT` or a `MODULE`; a `SYSTEM` has no parent; only a
  `SYSTEM` can be external; names are unique among siblings.
- Annotatable through `AnnotatableTypeRegistry`; assistants can review them.
- Commands for create, edit, move (change parent) and delete, where deleting an element deletes
  its descendants (with the delete cascade and MySQL IT every new entity needs); REST, CLI and
  MCP through the gateway.
- `project.xsd`: optional `<solutionElements>` with `<element kind="…">` nested by parent;
  import / export and round-trip tests; a Flyway migration.
- Search and the project tree include them.

## Acceptance criteria

- Create, edit, move, delete and round-trip a system with containers and components; deleting a
  system takes its descendants with it.
- A container with no system, or an external container, is refused with a message saying why.
- An older project file without the new elements still imports.
- Assistants raise annotations on an element like any other entity.

## Notes

Size 5. Two concrete classes were 8 in the first draft. No UI in this child. Code-level kinds
(classes, functions) are left out on purpose: they go stale when edited by hand and are better
derived from code (#509). Decide at review: whether an actor can be marked "part of the system",
or is modeled as an element instead (the spike's Automated Assistant case).

---
# Modeling: relationships between actors and solution elements

## Summary

Relationships in the solution model: actors (C4's people) to solution elements, and between
elements, each able to cite the use cases it realizes.

## Work

- A `ModelRelationship`: from and to (an actor or a solution element of any kind), description,
  technology, and a set of realized use cases.
- Commands, gateway, MCP; `project.xsd` and round-trip; deletes cascade from either end.
- A use case linked to a relationship shows it on its page.

## Acceptance criteria

- An actor-to-container relationship citing two use cases round-trips.
- A relationship between an element and its own ancestor is refused.
- Deleting a use case removes it from the relationships that cite it, not the relationship.

## Notes

Size 5. Depends on the solution elements child. A use case is a trace link on a
relationship, not a relationship itself: the spike showed C4 merges relationships per pair.

---
# Modeling: edit solution elements and relationships in the app

## Summary

Edit solution elements and their relationships in the app.

## Work

- A Model section in the project: the elements as a tree (systems, then containers, then
  components); one element editor whose fields follow the kind (technology for containers and
  below, external for systems), and a relationship editor with use case pickers, following the
  existing editor shell, with Annotations and approval like other editors.
- Add a child of the right kind from a tree node; drag to move, within the level rules.
- Sidebar and project tree entries.
- Empty state that explains the model is optional.

## Acceptance criteria

- Create a system, two containers and a relationship citing a use case without leaving the app.
- e2e for the flow; unit tests for each editor.

## Notes

Size 5. Depends on the two entity children.

---
# Modeling: C4 views in the app and Structurizr DSL export

## Summary

C4 system context and container views in the app, and a Structurizr DSL export.

## Work

- Build a Structurizr workspace in-process from the model (`structurizr-core`), mapping kinds to C4
  levels (`SYSTEM` → software system, `CONTAINER` → container, `COMPONENT` → component; modules
  fold into their component), people from the actors that have relationships, and `requel.key`
  properties on every element.
- Export views with `structurizr-export` (Mermaid for the app, PlantUML and C4-PlantUML for
  download) and the workspace as DSL (a built-in report generator).
- Show the views with the shared diagram component on the Model section and a system's page.
- Run Structurizr's inspections and show their findings beside the views, without blocking.

## Acceptance criteria

- The DSL export of a project validates with Structurizr's own parser (a test).
- The Requel sample project with the spike's systems and containers gives the same two views as
  the spike.

## Notes

Size 3. Depends on the elements and relationship children. Apache 2.0 libraries, already proven in
the #383 spike.

---
# Modeling: solution elements in traceability

## Summary

Show the solution side on the traceability page: which use cases no relationship realizes, and
which elements realize no use case.

## Work

- Extend the traceability service and page (#497) with a model column and the two gap kinds.
- MCP `getTraceability` includes them.

## Acceptance criteria

- An element with no relationship citing a use case is listed as a gap; so is a use case no
  relationship cites, once the project has any elements (a project with none shows no gaps).
- The gap list can be filtered by kind.

## Notes

Size 2. Depends on the relationship child.

---
# Modeling: propose a C4 model from the requirements with AI

## Summary

Draft a C4 model from the requirements with AI: proposed solution elements (systems and
containers) and relationships, each with a reason and the requirements it comes from, to accept, edit or reject.

## Work

- A bundled `PROPOSE`-kind definition (#511) whose candidates are solution elements and
  relationships; context providers for actors, use cases with steps and roles, constraint goals
  and the glossary.
- The review screen from #511 shows them; accepting creates the entities with provenance.
- Candidates name what they invented (technologies, containers no requirement mentions) apart from
  what they derived, as the spike's `requel.source` did.

## Acceptance criteria

- On the Requel sample project, the keyless dev provider returns a fixed proposal that accepts
  cleanly (an IT).
- Rejected candidates leave nothing behind.

## Notes

Size 5. Depends on the elements and relationship children.

---
# Modeling: design and tasks report generator

## Summary

A built-in generator for `design.md` and `tasks.md` from the C4 model and the requirements, citing
keys, for spec-driven agents.

## Work

- `design.md`: the context and container views (Mermaid), each container with its technology,
  responsibilities and the use cases it realizes, and the constraints that apply.
- `tasks.md`: one task per realized use case per container, in dependency order where
  relationships give one, each citing the use case and container keys.
- Two generators, or one with a part parameter, whichever fits the report generator model.

## Acceptance criteria

- Golden-file tests on the spike's model.
- Every task cites at least one requirement key, and every realized use case appears in a task.

## Notes

Size 3. Depends on the C4 views child. With the requirements generator, this gives Kiro / Spec
Kit's three files from Requel.
