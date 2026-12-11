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
