# #583 Modeling: relationships between actors and solution elements — plan

https://github.com/rreganjr/Requel/issues/583

## Summary

Adds the arrows to the solution model as a new entity, the **model relationship**. A relationship
goes from an actor or a solution element (#582) to another actor or element. It has a
description, a technology, and the use cases it realizes, which are trace links. It is a full
project entity: it has a key (`RL-`), annotations, tags, approval (#501), search, an assistant
review, export and import, and is reachable through the gateway (REST, CLI, MCP). The use case
page lists the relationships that cite the use case, read-only. Editing relationships in the app
is #584.

## Locked decisions

### At review (Ron)

- **One relationship per direction.** A→B is unique, and B→A is a separate relationship. Creating
  a second A→B is refused with a message that names the existing one, so the use cases go on that
  one instead. This matches C4, which merges relationships per pair (the spike, #383).
- **Ends:** actor→element, element→actor and element→element. Refused: actor→actor, an element to
  itself, and an element to its own ancestor or descendant.
- **Full entity, key `RL-`.** Keyed, annotatable, taggable, reviewable and approvable, and
  included in search, the project content and the project model, like an element.
- **The use case page shows a read-only "Realized by" list** in this ticket. Each row shows the
  from and to names (actor or element) and the technology. The list is not editable here
  (#584 adds editing).

### The entity (my calls)

- `ModelRelationship` (`project-domain`) and `ModelRelationshipImpl` (`project-jpa`), table
  `model_relationships`.
- **Ends as typed foreign keys, not `@Any`.** Each end has two nullable columns:
  `from_actor_id` / `from_element_id` and `to_actor_id` / `to_element_id`. Exactly one of each
  pair is set; a check in the entity and the command enforces that. Real foreign keys keep MySQL
  honest on delete. The domain exposes `getFrom()` / `getTo()` as `ProjectOrDomainEntity`, plus
  `getFromType()` / `getToType()` ("Actor" or "SolutionElement").
- **Ends are fixed once created.** To change one, delete the relationship and create another,
  just as an element's kind is fixed.
- `text` is the description, as on every text entity. `technology` is optional free text.
  Structurizr wants a technology on every relationship, so #585 deals with a missing one at
  export time; it isn't required here.
- **Use cases:** a many-to-many, `model_relationship_use_cases`, with the relationship as owner.
- **Name:** a relationship has no name of its own. `getName()` derives "Customer → Web App" from
  the ends, for descriptions, search results and references. It isn't stored.
- Project only, like elements: `getModelRelationships()` is on `ProjectOrDomain`, and a domain's
  is empty.

### Commands

- **`EditModelRelationship`** creates a relationship when no id is given. `fromType`/`fromId`
  and `toType`/`toId` are then required. It edits the description, technology and use cases.
  `useCaseIds`, when given, replaces the set; when absent it leaves the set alone (a partial
  update).
- **`AddUseCaseToRelationship` / `RemoveUseCaseFromRelationship`** add or remove one citation
  without resending the set. This follows the #578 AddScenarioToStory pattern and is what the
  #584 picker will call.
- **`DeleteModelRelationship`**.
- **Refusals name the rule:**
  - "A relationship can't join two actors; Customer and Admin are both actors."
  - "Web App is inside Shop, so they can't be related."
  - "Customer → Web App already exists (RL-7Q2K9M); add the use case to it."
- **Cascades:**
  - Deleting an actor or a solution element deletes the relationships at either end. A subtree
    delete covers every element in the subtree. `DeleteProject` deletes relationships before
    elements and actors.
  - Deleting a use case removes only the citation; the relationship stays (AC).
  - Moving an element so that it becomes an ancestor or descendant of one of its relationship's
    other ends is refused, naming the relationship.
- **Permissions:** `ModelRelationship[Edit/Grant/Delete/Approve]`. SolutionElement's Edit, Delete
  and Grant imply the matching relationship permission, so element editors (and, transitively,
  actor editors) can draw the arrows without a new grant.

### Reads

- `GET /api/projects/{name}/relationships` lists every relationship in a stable order (from
  name, then to name). `/{id}` returns one, with its blocking issues. The DTO carries from/to as
  `EntityReferenceDto` (type, id, name, key), the technology, the use cases as references, and
  the review.
- `getEntity`, `getEntityNeighbors` (from, to, useCases), `getEntityByKey` and search know the
  type.
- `UseCaseDto` gets `relationships`, the ones that cite the use case: `{id, key, from, to,
  technology}`.
- `getProjectContent` gets a `relationships` section: from and to as type and id, plus the
  use case ids.
- `getProjectModel` gets `relationships`: from and to as key and name, plus the use cases as key
  and name.
- The baseline diff covers relationships: the ends are links and the use cases are links.

### Export and import

- An optional `<relationships>` section in `project.xsd` (both copies). Each `<relationship>`
  has `from` and `to` attributes (IDREFs to an `actor` or `solutionElement` id), `id`, `key`,
  `technology`, `text`, and `<useCases><useCaseRef>…</useCaseRef></useCases>`. The key pattern
  gains `RL`.
- Import runs after actors, solution elements and use cases. An end that doesn't resolve, a
  broken end rule or a second relationship for the same direction is refused as an import error
  naming the rule.

### UI

- On the use case editor page, a read-only "Realized by" section appears when the use case has
  relationships. Each row reads "Customer → Web App · HTTPS", with the ends shown as text (pages
  for elements and relationships arrive in #584). The section is hidden when there are none.

### Flyway

- `V59__model_relationships.sql` creates:
  - the table, with the four end columns as foreign keys to `actors` and `solution_elements`;
  - `model_relationship_use_cases`;
  - the annotations and glossary-term join tables, plus the usual review and key columns.

## Step-by-step

1. Domain: `ModelRelationship`, the end rules (one helper the command and importer share), key
   prefix `RL`, the commands, and the factory methods.
2. JPA: `ModelRelationshipImpl` and V59; the registries (annotatable, taggable, provenance,
   ignorable, glossary referers); permissions and the implied rules.
3. Commands: edit/create, add/remove use case, delete. Cascades in the actor, element (and
   subtree), use case and project deletes; the guard on element moves.
4. Gateway: DTOs, inputs, registrar, allowlist, list/detail endpoints, getEntity and neighbors,
   key and search, `UseCaseDto.relationships`, the content and model sections, the baseline diff.
5. Assistants: reviewable types, context pack snapshot, analysis dispatcher and target loader.
6. XSD, export and import.
7. Angular: `relationships` on the use case model, and the read-only "Realized by" section with
   its spec.
8. Tests (below), docs (`SOLUTION_ELEMENTS.md` gains a Relationships section), verify script,
   commit and PR files.

## Test plan

- `ModelRelationshipCommandsIT`:
  - create actor→container citing two use cases;
  - each refused end (actor→actor, element→itself, element→ancestor and →descendant);
  - a duplicate direction refused while the reverse is allowed;
  - edit description, technology and the use case set; add and remove one use case;
  - deleting a use case keeps the relationship and drops the citation;
  - deleting an actor, an element or a subtree deletes its relationships;
  - a move that would break a relationship is refused;
  - deleting the project leaves no rows.
- `ModelRelationshipDeleteMySqlIT`: the same cases on MySQL with Flyway (Testcontainers),
  because the end foreign keys only bite there. I'll also run it locally against MySQL 8.
- Round trip (AC): an actor→container relationship citing two use cases, plus element→element,
  round-trips with key, technology, annotations, and validation against the XSD. A file with a
  broken end is refused.
- `AuthorizationIT`: element editors get relationship Edit (implied); a reader is refused; REST
  create, list and detail.
- `ProjectContentIT`: the content and model sections, search, key, getEntity and neighbors, and
  `UseCaseDto.relationships`.
- `AiReviewDispatchIT`: the fallback reviews a relationship, and lexical runs on save.
- Unit: the end-rule helper, `BaselineDiffTest`, `EntityKeysTest`, the importer, and the
  catalogue tests (permissions count, MCP inputs, descriptions).
- Angular: the use case editor spec renders "Realized by" rows and hides the section when empty.
  No e2e: the section is read-only, and #584's editor gets the e2e.

## Out of scope

- Editing relationships in the app, element pages, the project tree (#584).
- C4 views and the Structurizr/Mermaid export, including filling in a missing technology (#585).
- The traceability gaps (#587).

## Risks

- **Polymorphic ends.** The two columns per end keep foreign keys real but make uniqueness a
  command check rather than a unique index, because MySQL unique keys ignore NULLs. Concurrent
  duplicate creates are unlikely; the import and the command both check.
- **Delete ordering on MySQL:** relationships go before their ends everywhere. The MySQL IT
  covers it.
- **Touchpoints:** the same registry list #582 touched. The #582 commit is the checklist.

## AC mapping

| AC | Where |
| --- | --- |
| An actor-to-container relationship citing two use cases round-trips | `ProjectXmlStreamingRoundTripIT` |
| A relationship between an element and its own ancestor is refused | `ModelRelationshipCommandsIT` |
| Deleting a use case removes it from the relationships that cite it, not the relationship | `ModelRelationshipCommandsIT` (H2 and MySQL) |
| A use case linked to a relationship shows it on its page | Angular use case editor spec, `ProjectContentIT` (`UseCaseDto.relationships`) |
