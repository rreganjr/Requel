# #584 Modeling: edit solution elements and relationships in the app — plan

https://github.com/rreganjr/Requel/issues/584

## Summary

Adds a **Model** section to the project: one page with the solution elements as a tree and the
relationships as a table, an element editor and a relationship editor in the existing editor
shell (#525), and a Model entry, with counts, in the sidebar tree and the project workspace.
Elements are added from a tree node as a child of the right kind and moved by dragging in the
tree or with a "Move to…" picker. The backend from #582 and #583 already has every command and
read this needs; the only backend change is two counts on `ProjectDto`.

## Locked decisions

### At review (Ron)

- **One Model page**, `/projects/:name/model`: the element tree, then the relationships table.
  Editors at `/projects/:name/model/elements/:id` and `/projects/:name/model/relationships/:id`
  (`new` for create).
- **Move:** drag in the tree, with each drop checked against the level rules before it is sent,
  plus a "Move to…" parent picker in the element editor for keyboard users.
- **Counts:** `ProjectDto` gains `solutionElementCount` and `modelRelationshipCount`; the Model
  entry shows their sum, as `Model (n)`, like the others.
- **End pickers** list actors and elements and hide the pairs the rules forbid (two actors, an
  element and itself, an element and its ancestor or descendant). The server's refusal still
  shows if one slips through.

### The page (my calls)

- **Tree:** PrimeNG `p-tree` from `GET /solution-elements` (already in tree order with depth),
  systems at the root. Each node shows the name, kind icon and technology, and links to its
  editor. A node's menu offers "Add container" / "Add component" / "Add module" (the next level
  down only, from `SolutionElementRules`), so the kind never has to be chosen by hand. A
  "New system" button sits above the tree.
- **Drag:** `p-tree` `draggableNodes`/`droppableNodes` with `validateDrop`: a drop is accepted
  only where the level rules allow the parent (a container under a system, and so on) and never
  into the node's own subtree. An accepted drop sends `MoveSolutionElement`; on a refusal the
  tree reloads and the server's message shows in a toast.
- **Relationships table:** from, to, technology, use-case count; ordered by ends (the read's
  order). A "New relationship" button opens the editor.
- **Empty state:** when there are no elements, a short card says the model is optional: it
  describes what is built (systems, containers, components) and how it links back to the use
  cases, and nothing else in the project needs it. It has a "New system" button.

### The editors (my calls)

- **Element editor** in the editor shell, with key, review status, annotations, terms used and
  approval, like the actor editor. Fields follow the kind: name, kind (read-only after create),
  description, **technology** for containers and below, **external** for systems. The parent
  shows as a link, with "Move to…" opening a picker of allowed parents. A **Relationships**
  section lists the relationships at this element in both directions, each linking to its
  editor, with "New relationship from here".
- **Relationship editor** in the editor shell: **From** and **To** pickers (actors and
  elements), which can't change once it is created (the server refuses), **technology**,
  **description**, and a **Use cases** list with add and remove (`AddUseCaseToRelationship` /
  `RemoveUseCaseFromRelationship`, the same pattern as the use case's goals). The title is the
  ends' label ("Customer → Web App").
- `entity-selector-dialog` gains a `SolutionElement` type and an `excludeRefs` input (type and
  id), because in a mixed actor/element list an id alone is ambiguous.
- Fold-ins: the use case page's "Realized by" rows (#583) link to the relationship editor;
  `ENTITY_ROUTES` gains `SolutionElement` and `ModelRelationship`, so search, traceability and
  the issue lists link to the new pages; the project workspace's review summary includes both
  types.

### Backend

- `ProjectDto`: `solutionElementCount`, `modelRelationshipCount` (with a backward-compatible
  constructor, as the other DTOs did in #583). Filled in by `ProjectQueryController.toProjectDto`
  and `ProjectCommandRegistrar`.

## Step-by-step

1. `ProjectDto` counts, both places that build it; the Angular `ProjectDto` model.
2. Angular models and services: `solution-element.ts`, `model-relationship.ts` (extend),
   `SolutionElementService`, `ModelRelationshipService` (list, get, and commands through
   `CommandService`).
3. `entity-selector-dialog`: `SolutionElement`, `excludeRefs`.
4. Model page: tree (add child, drag, validated drop), relationships table, empty state.
5. Element editor; relationship editor.
6. Routes in `projects.routes.ts`, sidebar entry and navigation, workspace count card and review
   rows, `ENTITY_ROUTES`, "Realized by" links.
7. Unit, a11y and e2e tests; `doc/architecture/SOLUTION_ELEMENTS.md` gets a short "In the app"
   paragraph.

## Test plan

- **Unit:** model page (tree build, add-child kinds, `validateDrop` for each level rule and the
  own-subtree case, empty state, table); element editor (fields per kind, save, move picker's
  allowed parents, relationships section); relationship editor (end filtering for each rule,
  create, ends locked on edit, add/remove use case, server error shown); selector
  (`SolutionElement`, `excludeRefs`); sidebar/workspace counts; `ProjectDto` counts in an IT.
- **a11y:** the two editors and the model page, like the other `*.a11y.spec.ts`.
- **e2e** (`model-584.e2e.ts`): the AC flow, which creates a system, two containers under it and
  a relationship between the containers that cites a use case, then checks it on the use case's
  "Realized by"; and a move by "Move to…". Drag stays at unit level because Playwright drag on
  `p-tree` is flaky.

## Out of scope

- C4 diagrams and Structurizr export (#585); traceability rows for elements (#586); AI drafting
  of a model (phase 3).
- Editing relationships from the use case page (it stays a read-only list with links).

## Risks

- `p-tree` drag-and-drop with validation: if `validateDrop` misbehaves in PrimeNG 21, the
  fallback is drag handles that open the "Move to…" picker preselected.
- A big UI ticket for one PR. If it runs long, the relationship editor could split off, but I
  expect it to fit in size 5.

## AC mapping

| AC | Where |
|---|---|
| Create a system, two containers and a relationship citing a use case without leaving the app | Model page, element and relationship editors; `model-584.e2e.ts` |
| e2e for the flow; unit tests for each editor | Test plan above |
