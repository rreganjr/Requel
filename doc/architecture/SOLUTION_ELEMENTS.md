# Solution elements

A project's requirements describe the problem: goals, stories, actors, use cases. Its
**solution elements** describe what is built to meet them: the software systems, the
containers inside them, the components inside those, and the modules inside components. The
levels follow the C4 model, and the C4 export (#585) reads them as-is.

## The model

One entity, `SolutionElement` (`project-domain`), implemented by `SolutionElementImpl`
(`project-jpa`, table `solution_elements`, Flyway `V58`). Each element has:

| Field | Rule |
| --- | --- |
| `name` | Required. Unique among its siblings, ignoring case. Two systems can't share a name, nor two containers of one system; a container in another system can. |
| `text` | What it is responsible for. Optional. |
| `kind` | `SYSTEM`, `CONTAINER`, `COMPONENT` or `MODULE`. Fixed once created. |
| `parent` | None for a `SYSTEM`; a `SYSTEM` for a `CONTAINER`; a `CONTAINER` for a `COMPONENT`; a `COMPONENT` or a `MODULE` for a `MODULE`. |
| `technology` | Free text, such as "Spring Boot" or "MySQL 8.4". Optional, on every kind. |
| `external` | True only on a `SYSTEM` that someone else builds and the project depends on. |
| key | `SE-` and six characters (#542). |

`SolutionElementKind` holds the level rules (`placementProblem`, `externalProblem`), so the
commands and the importer refuse a break with the same message, naming the rule:

- "A CONTAINER must sit in a SYSTEM; Web App has no parent."
- "Only a SYSTEM can be external; Web App is a CONTAINER."
- "There is already a CONTAINER named API in Shop."

Like the other requirement entities, an element is keyed, reviewable (#501), annotatable,
taggable and linkable to a source (#272), and the lexical assistants and the AI review's fallback
definition run on it.

An AI agent that is part of the solution is an element (a `CONTAINER` or `COMPONENT`), not an
actor. Actors stay the people and outside systems that use the solution.

## The tree

`parent_id` is a self-referencing foreign key. `children` is its inverse side, and the
project's `getSolutionElements()` holds every level. `SolutionElements.inTreeOrder` reads them
as the tree: each system by name, then its descendants depth first, each level by name. The
list and detail reads, the project content and the project model all use that order.

Deletes go deepest first, so the foreign key never points at a deleted row:
`DeleteSolutionElement` deletes an element's whole subtree that way, and `DeleteProject` deletes
each system with its subtree. Elements live on projects only; a domain carries none.

## Commands and reads

| | |
| --- | --- |
| `EditSolutionElement` | Creates an element when no id is given (name and kind required, parent for all but a system), or edits its name, text, technology and external flag. The kind can't change. |
| `MoveSolutionElement` | Puts an element, with its subtree, under another parent within the rules. A move into its own subtree is refused. |
| `DeleteSolutionElement` | Deletes the element and everything under it. |
| `GET /api/projects/{name}/solution-elements` | Every element in tree order, with its depth. |
| `GET /api/projects/{name}/solution-elements/{id}` | One element, with its parent, children and blocking issues. |

`getEntity`, `getEntityNeighbors` (parent and children), `getEntityByKey` and the project search
know the type, so REST, the CLI and MCP reach it the same way as the others.

Permissions are `SolutionElement[Edit]`, `[Delete]`, `[Grant]` and `[Approve]`. Whoever holds
`Actor[Edit]`, `[Delete]` or `[Grant]` holds the matching element permission
(`StakeholderPermissionRules.IMPLIED`), so a project's existing editors can work on elements
without a new grant.

## Export and import

`project.xsd` has an optional `<solutionElements>` section; each system is a
`<solutionElement>` with its descendants nested inside it, so the file's nesting is the tree.
Files from before 2.2 have no such section and import as before. The importer builds parents
before children and holds the file to the level rules, refusing a broken tree as an import
error that names the rule.

## Relationships

A **relationship** (#583, key `RL-`) says one end uses or talks to another: a customer uses the
web app, the web app calls the API over HTTPS. The ends are an actor and an element, or two
elements. These are refused, each with a message that names the rule
(`ModelRelationshipEnds`):

- an end that is neither an actor nor a solution element;
- two actors;
- an element related to itself;
- an element related to one of its own ancestors or descendants, since the outer one already
  holds the inner.

There is one relationship per direction: a second Customer → Web App is refused and points at
the first, so a new use case is added to the existing relationship. Web App → Customer is a
different relationship. A relationship has no name of its own; it reads as its ends,
"Customer → Web App". Its ends can change, or be swapped, under the same rules (#609); it keeps
its key, description and use cases. It carries an optional
technology ("HTTPS", "JDBC") and the use cases it realizes. Like the other entities it can be
annotated, tagged, reviewed and cited in the glossary.

| | |
| --- | --- |
| `EditModelRelationship` | Creates a relationship (from and to, each with its type `Actor` or `SolutionElement`), or edits its description, technology and use cases. |
| `AddUseCaseToRelationship` / `RemoveUseCaseFromRelationship` | Adds or removes one use case. |
| `DeleteModelRelationship` | Deletes the relationship. The use cases and ends stay. |
| `GET /api/projects/{name}/relationships` | Every relationship, ordered by its ends. |
| `GET /api/projects/{name}/relationships/{id}` | One relationship, with its ends and use cases. |

A use case's detail lists the relationships that realize it, which the use case page shows
read-only under "Realized by".

Deleting an actor or an element deletes the relationships at it; for an element that covers its
whole subtree. Deleting a use case takes it off the relationships that cite it. A move that would
put a relationship's end inside its other end is refused until that relationship is deleted.

Permissions are `ModelRelationship[Edit]`, `[Delete]`, `[Grant]` and `[Approve]`. Whoever holds the
matching `SolutionElement` permission holds the relationship one (so, through #582, an actor
editor does too).

The export has an optional `<relationships>` section after the use cases. Each `<relationship>`
names its ends by their `from` and `to` ids and lists its use cases as `<useCaseRef>`s; the
importer holds the file to the same end and duplicate rules.

## In the app

The project's **Model** page (#584, `/projects/{name}/model`, with a Model entry and count in the
sidebar and the workspace) shows the elements as a tree and the relationships as a table. A tree
node adds a child of the next kind down (a container under a system, and so on), and an element
moves by dragging it onto its new parent or with **Move to…** on its page; both check the level
rules before they send `MoveSolutionElement`. The element editor's fields follow the kind:
technology for containers and below, external for systems. The relationship editor's From and To
pickers hide the ends the rules forbid and the ones that already have a relationship that way;
the ends are fixed once it is created. The use case page's "Realized by" rows open the
relationship. The model is optional, and the empty page says so.

## C4 views and the DSL

#585 draws the model as [C4](https://c4model.com/) views with Structurizr's Java libraries
(Apache 2.0). It uses version 5.0.3, the last release built for Java 17. `C4Workspace` builds a
Structurizr workspace from the project in the server, as follows:

- A system is a software system, tagged `External` when external. A container is a container,
  and a component a component.
- A module folds into the component it sits in, so a relationship at a module is drawn at that
  component.
- An actor that has a relationship is a person, or, when its kind is System (#611), a software
  system tagged `External`. One named like a system gets " (actor)" added to its name.
- Every element and relationship carries its key as the property `requel.key`.
- A relationship's description is its own, or else the names of the use cases it realizes.
- A container whose technology mentions a database (MySQL, PostgreSQL, Oracle, SQL Server,
  SQLite, MongoDB, Redis, or "database") is tagged `Database` and drawn as a cylinder.

Each system the project builds (not an external one) gets a **system context** view. It also gets
a **container** view when it has containers. Views are laid out left to right.

| | |
| --- | --- |
| `GET /api/projects/{name}/diagrams/c4/views` | The views there are, each with the `items` it shows (#621). |
| `GET /api/projects/{name}/diagrams/c4?system=&view=context\|container&format=` | One view, as `mermaid` (the default), `plantuml` or `c4plantuml`. The system is given by id or key. `interactive=true` (Mermaid only) adds the drawing and its `nodes`; see below. |
| `GET /api/projects/{name}/diagrams/c4/findings` | What Structurizr's inspections found, each naming its element or relationship. |

The gateway's `getDiagram` (MCP and the CLI's `requel diagram`) takes the types `context` and
`container`, with a `system` argument.

The Model page (#621) shows the views and the findings on their own tabs, and a system's page shows its
own views. The
findings are only the ones Requel lets you fix: missing descriptions, missing technologies, and
elements in no view. Structurizr's documentation, decisions, workspace scope and tooling
inspections are left out, because Requel has no place for any of them. Components are never
reported as missing from a view, because there are no component views. Findings never block
anything.

### Selecting in a view

The Model page draws a view it can select in. With `interactive=true` the view read returns what it always
does, and two more fields:

- `drawing` is the Mermaid text to draw. `C4DrawingExporter` writes it from the same Structurizr view as the
  source: short labels, and classes (`rq-c4-person`, `rq-c4-external`) instead of colours, so the app's theme
  colours it (`c4-look.ts`). `text` is still the source that Show source, the CLI and MCP give.
- `nodes` lists what stands for one item of the model: a `marker`, a `shape` (`node`, `boundary` or `line`)
  and the `item` with its type, id and key. A marker is a class on a node or boundary, and a line's own
  Mermaid edge id. The app never goes by a name or by an id Mermaid makes up.

A line is in `nodes` only when it stands for one relationship. Structurizr draws one line between two
systems for all the relationships between things inside them. `C4Workspace.relationshipsOn` says which those
are, and the line's label says how many more there are.

Mermaid runs in strict mode, and the app makes the marked parts buttons after the SVG is sanitized
(`c4-canvas.ts`). The tab, the system, the view and the selected item are in the page's address (`tab`,
`system`, `view`, `item`), and nowhere else.

The built-in **Structurizr DSL** report generator (`structurizr-dsl`,
`xslt/project2structurizr-dsl.xslt`) writes the same workspace as
[Structurizr DSL](https://docs.structurizr.com/dsl), with the same views and styles. It downloads
as `.dsl` and opens in Structurizr's own tools. `C4ViewsIT` parses its output with Structurizr's
parser and checks that it holds the same elements and relationships as the in-process workspace.
The sample project (`doc/samples/Requel.xml`) holds the model the #383 spike drew, and gives the
spike's two views.

#588 adds two more built-ins for spec-driven tools: **design** (`design-md`) draws the same views
as Mermaid in a `design.md`, with each container and the use cases it realizes, and **tasks**
(`tasks-md`) turns them into a `tasks.md`, one task per use case per container in dependency
order. Both are described in
[emit-design-format.md](../guides/emit-design-format.md).

## Traceability

#586 adds the solution side to the traceability page and to `getTraceability` (#497). A
relationship realizes the use cases it cites. Each goal's row gets two more columns:
**Relationships**, the relationships that cite one of the goal's use cases, and
**Solution elements**, the elements at their ends. The page shows these columns only when the
project has a solution element (`modeled` in the response).

There are two more gap kinds, both listed only when the project has a solution element:

| Kind | Listed when |
|---|---|
| `USE_CASE_NOT_REALIZED` | No relationship cites the use case. |
| `ELEMENT_WITHOUT_USE_CASE` | Neither the element nor any element below it is an end of a relationship that cites a use case. |

Coverage rolls up the way C4 rolls relationships up: a container on a cited relationship covers
its system too. It never rolls down, so a covered component's modules are judged on their own.
External systems are judged like the rest.

The gaps can be filtered by kind:
- on the page, with a filter kept in the `kinds` query parameter;
- over REST, MCP and the CLI (`requel traceability --kinds`), with a comma-separated `kinds`
  parameter.

The filter keeps only those gaps and always returns the goals whole. An unknown kind is refused
with the valid kinds.

## Proposing a model

#587: **Propose a model** on the Model page asks the AI for a C4 model of the project's
requirements: systems, their containers, and the relationships between them and the actors. Each
proposed element or relationship has:
- a reason;
- the keys of the requirements it comes from;
- what it invented: the element itself, or its technology.

You accept, edit or reject each one on the import review screen. Accepting creates it, linked to
the source `model`, with a note that keeps the reason. Something the project already has is
linked, not duplicated.

How it is set up is in `doc/guides/AI_ASSISTANT_SETUP.md`, section 11f.
