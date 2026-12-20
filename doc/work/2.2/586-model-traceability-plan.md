# #586 Modeling: solution elements in traceability — plan

https://github.com/rreganjr/Requel/issues/586

## Summary

Adds the solution side to the traceability page (#497) and to `getTraceability`:

- The goal matrix gets two model columns: the solution elements and the relationships that
  realize each goal's use cases.
- Two new gap kinds: use cases no relationship realizes, and solution elements that realize no
  use case.
- Gaps can be filtered by kind, on the page and through a `kinds` parameter on REST, MCP and the
  CLI.

Size 2. #583's relationships, which this builds on, are merged.

## Locked decisions

### At review (Ron)

- **Model column:** both. Each goal row gets a **Solution elements** column and a
  **Relationships** column:
  - Relationships: every relationship that cites one of the goal's use cases, shown as
    "from → to".
  - Solution elements: the solution elements at either end of those relationships.
- **Roll-up:** a parent counts through its children. A system, container or component is not a
  gap when it, or any element below it, is an end of a relationship that cites a use case. This
  matches how C4 rolls relationships up (#585). Credit only flows upward: a module under a
  covered component is still judged on its own.
- **Filter:** on the page and in the API. `kinds` takes a comma-separated list of kind names,
  like `getProjectModel`'s `entityTypes`.

### My calls

- **Kind names and order:**
  - `USE_CASE_NOT_REALIZED`, headed "Use cases no relationship realizes";
  - `ELEMENT_WITHOUT_USE_CASE`, headed "Solution elements that realize no use case".

  Both are appended to `TraceGapDto.KINDS`, after `STAKEHOLDER_WITHOUT_GOAL`, so existing
  consumers see the old kinds in the old order.
- **The use-case gap needs a model.** It is listed only when the project has at least one
  solution element (AC 1). A project with no elements shows neither new gap.
- **External elements are judged like the rest.** A relationship to an external system (the
  sample's API → Email) can cite a use case, and when none does, the external system is a gap.
  This isn't exempted, so the gap list stays one rule.
- **DTO:**
  - `GoalTraceDto` gains `elements` and `relationships`, two lists of `EntityReferenceDto` sorted
    by name. Its existing constructors keep working and pass empty lists.
  - `TraceabilityDto` gains `modeled` (the project has any solution element). The page uses it to
    show the two columns only for projects that have a model, so old projects look as they did.
- **`kinds` filters the gaps only.** The goal matrix always comes back whole.
  - An absent or blank `kinds` means every kind.
  - An unknown kind is a 400 that names the valid kinds. MCP and the CLI report the same message.
- **The page filters in the browser.** It already holds every gap, so it doesn't refetch. The
  filter is a PrimeNG multi-select of the kinds that have gaps, each with its count. The
  selection is kept in the URL (`?kinds=...`), so a filtered view can be linked. The heading
  shows "Gaps 3 of 12" while a filter is on.

## Contracts

```
GET /api/projects/{name}/traceability?kinds=USE_CASE_NOT_REALIZED,ELEMENT_WITHOUT_USE_CASE
GET /api/gateway/projects/{name}/traceability?kinds=...      (gateway, same param)
QueryGateway.getTraceability(String projectName, String kinds)   // new primary method
QueryGateway.getTraceability(String projectName)                 // default: (name, null)
MCP getTraceability { projectName, kinds? }
CLI requel traceability PROJECT [--kinds K1,K2]
```

```java
record GoalTraceDto(Long id, String name, boolean realized, List<EntityReferenceDto> stakeholders,
        List<EntityReferenceDto> actors, List<EntityReferenceDto> stories,
        List<EntityReferenceDto> useCases, String entityKey,
        List<EntityReferenceDto> elements, List<EntityReferenceDto> relationships)
record TraceabilityDto(List<GoalTraceDto> goals, List<TraceGapDto> gaps, boolean modeled)
```

`realized` keeps its #497 meaning (a story or use case references the goal). The model columns
add to it; they don't redefine it.

## Step-by-step

1. **`TraceGapDto`:** add the two kinds and append them to `KINDS`. Add
   `TraceGapDto.parseKinds(String)`, which returns the kinds asked for in `KINDS` order and
   throws `IllegalArgumentException` naming the valid kinds when one is unknown.
2. **`TraceabilityService.traceability(project, kinds)`:**
   - One pass over `project.getModelRelationships()` builds use case → citing relationships, and
     the set of elements covered (each solution-element end plus all its ancestors).
   - Each goal gets the relationships and solution-element ends of its use cases' relationships.
   - Gaps:
     - with any element, each use case with no citing relationship is a gap;
     - each element not in the covered set is a gap.
   - Filter the flat gap list by `kinds`.
   - The one-argument method stays and passes every kind.
3. **Reads:**
   - `ProjectQueryController` and `GatewayQueryController` take `@RequestParam(required=false)
     kinds`; an `IllegalArgumentException` becomes a 400 with the message.
   - The two-argument method goes on `QueryGateway`, with the one-argument default delegating to
     it, then on `RestQueryGateway`, `InProcessQueryGateway` and `StubProjectQueryGateway`.
4. **MCP and CLI:**
   - MCP: a `kinds` schema property; `QueryDescriptions.TRACEABILITY_KINDS` lists the kinds;
     `GET_TRACEABILITY` mentions the solution side.
   - CLI: `TraceabilityCommand` gets `--kinds`, the two new labels, and an elements and
     relationships line per goal.
5. **Angular:**
   - `models/traceability.ts`: the new DTO fields and the two `TRACE_GAP_KINDS` entries.
   - `traceability.ts`:
     - the two columns, shown when `modeled()`, with cells that link like the existing reference
       lists (`entity-routes` already routes `SolutionElement` and `ModelRelationship`);
     - the kind multi-select, `selectedKinds` read from and written to the `kinds` query param,
       a filtered `gapGroups`, and the "x of y" count.
6. **Docs:** a "Traceability" paragraph in `doc/architecture/SOLUTION_ELEMENTS.md` (the two
   gaps, roll-up, `kinds`).

## Test plan

- **`TraceabilityIT`** (H2, extends the #497 IT):
  - a project with no elements shows neither new gap, and `modeled` is false;
  - with elements:
    - an uncited use case is a gap;
    - a container on a citing relationship covers its system;
    - a sibling container with no citing relationship is a gap;
    - an uncovered module under a covered component is a gap;
    - an external system reached only by an uncited relationship is a gap;
  - a goal's `elements` and `relationships` come from its use cases' relationships, sorted by
    name;
  - `kinds` filters the gaps and leaves the goals;
  - an unknown kind gives a 400 through REST and an error through the in-process gateway.
- **The sample:** importing `doc/samples/Requel.xml` gives:
  - `modeled` true;
  - both of the sample's use cases realized, through REL_1;
  - element gaps API, Automated Assistant, Database and Email; Requel and the Web application
    are covered.

  This pins the roll-up on real data.
- **Unit tests:** `ProjectQueryControllerTest` (param passed through), `McpReadServiceTest`
  (`kinds` passed and described), `QueryCommandsTest` (`--kinds`, the new labels).
- **Angular:**
  - `traceability.spec.ts`: the columns appear only when `modeled`; the filter narrows the groups
    and updates the count; the URL param restores the selection; axe stays clean.
  - `traceability.service.spec.ts`: unchanged URL, plus the new fields.
- **e2e `traceability-586.e2e.ts`:** build a small model over the API, open Traceability, see the
  element and use-case gaps, filter to one kind, reload, and the filter is still applied.

## Out of scope

- Coverage derived from scenarios or steps. Only relationships' cited use cases count, as the
  ticket says.
- Story ↔ element tracing. Stories aren't cited by relationships.
- A server-side page or URL for "just the gaps". The `kinds` param covers it.

## Risks

- **Wider DTOs.** `GoalTraceDto` and `TraceabilityDto` gain fields. These DTOs only go out of
  Requel; they are never read back in. JSON consumers ignore unknown fields, and the Java callers
  use the kept constructors.
- **Signature change.** `getTraceability` gains `kinds`. The one-argument default keeps every
  existing caller compiling, unlike #585's `getDiagram` change.
- **Matrix width.** Two more columns. They are hidden for projects with no model, and the table
  already scrolls.

## AC mapping

| AC | Where |
|---|---|
| An element with no use-case-citing relationship is a gap | `ELEMENT_WITHOUT_USE_CASE`; `TraceabilityIT`, the sample test, e2e |
| A use case no relationship cites is a gap, once the project has elements; none without | `USE_CASE_NOT_REALIZED`, gated on `modeled`; `TraceabilityIT` |
| The gap list can be filtered by kind | Page multi-select plus `kinds` on REST, MCP and CLI; spec, e2e, `TraceabilityIT` |
| MCP `getTraceability` includes them | Same DTO, plus `kinds`; `McpReadServiceTest` |
