# #617 Traceability views implementation plan

https://github.com/rreganjr/Requel/issues/617

Target release **2.3**.

## Summary

On Release 2.2, the Traceability page opens with a 26-row goal matrix. Users have to scroll past it to find the 24 reported gaps and their filter. Use **Coverage**, **Gaps**, and **Goal links** as three views of the existing Traceability page. Coverage is the entry point from the Project brief and from the base Traceability URL. Use **Item type** and **All checked items** in the UI.

| View | Approved mockup in `tmp/traceability-ux/` |
| --- | --- |
| Coverage | `03-traceability-coverage.png` |
| Gaps, opened from the Use cases row | `01-traceability-gaps.png` |
| Goal links | `02-traceability-goal-inspector.png` |

The mockups use Release 2.2 as a reference project. The observed 24 of 56 items with gaps is a reference outcome, with seven assistant stakeholder accounts excluded from the eligible set. Current UI counts always come from the selected project.

## 1. Coverage and shared data

- Open **Coverage** first. Show **All checked items** above the per-type table. Each assessed row shows a two-part bar, an explicit count such as “7 of 8 with gaps,” and a link to the matching gaps when there are any. The total row offers **View all gaps**.
- Derive every row from the applicable checks in the server traceability service. Reuse the lightweight summary read proposed in [#615](https://github.com/rreganjr/Requel/issues/615) for the Project brief. Land the shared contract once, preferably in #615, and use it from both screens. The read returns rows in the order of the table below, and #615 arranges them in its own mockup order. Keep the existing detailed API and gateway, MCP, and CLI consumers compatible.
- Sum the eligible counts and distinct affected counts by type for the total. Eligible records have at least one applicable check. Deduplicate affected records by entity type and ID across gap kinds. One story can contribute one affected item to Coverage and two findings to Gaps. The blue bar segment means **No reported gaps**.
- Keep the existing semantics for constraints, goals realized through refinement, nested scenarios, assistant stakeholder exclusions, and model ancestor coverage. Apply model checks only when a project has solution elements. Empty applicable types can show **No items to check**. Hide inapplicable model checks and show text in place of a bar when the overall denominator is zero.
- Load the summary on entry. Fetch the existing goal matrix and unfiltered gap entries when the detail views need them, then reuse the result while the project is unchanged. Show the Gaps and Goal links tab badges once detail data is available. The Gaps badge counts findings. Keep summary and detail loading and retry states independent. Discard stale responses if the user navigates to another project.

| Item type | Gap kinds used for counts and drilldowns |
| --- | --- |
| Goals | `GOAL_NOT_REALIZED` |
| Use cases | `USE_CASE_WITHOUT_GOAL`, `USE_CASE_NOT_REALIZED` when a model exists |
| Solution elements | `ELEMENT_WITHOUT_USE_CASE` when a model exists |
| Stakeholders | `STAKEHOLDER_WITHOUT_GOAL` |
| Actors | `ACTOR_NOT_USED` |
| Scenarios | `SCENARIO_NOT_IN_USE_CASE` |
| Stories | `STORY_WITHOUT_GOAL`, `STORY_NOT_IN_USE_CASE` |

## 2. Gaps and navigation

- Keep the existing `/projects/:name/traceability` route. Use query state for the active view and the existing `kinds` parameter for the gap-kind filter. Proposed values are `view=coverage`, `view=gaps`, and `view=goals`. `view=goals` also accepts `goal=<goal key or id>` to select a goal, so the Goal page (#627) can link back to the same selection. An unknown or removed value falls back to the list with no selection. A legacy URL carrying recognized gap kinds opens **Gaps** even without an explicit view.
- A per-type **View gaps** link selects the type's applicable kinds, opens **Gaps**, expands the matching groups, and brings focus to the first matching heading after the data renders. For example, the Use cases row opens the use-case groups and shows the seven model-relationship findings in the reference project. The total row clears the kind filter. Switching back to Coverage restores the project-wide counts.
- Provide **All gaps**, type shortcuts with finding counts, and local search by item name or key. Retain precise kind filtering for existing links and for types with more than one kind. Keep group labels and guidance specific to the missing link. Preserve direct links to the existing editors, and preserve the ability to show multiple gap findings on the same item.
- Keep the view and kind selection shareable and compatible with reload and browser Back. A filter or search with no matches offers a clear way to reset it. A project with no findings gets a separate, accurate empty state.

## 3. Goal links and matrix

- Use a searchable goal list with a status filter and a selected-goal detail pane on wide screens. Include the goal name, key when available, and the current statuses for realized, realized through refining goals, constraint, and not realized. List the selected goal's existing references with direct links to use cases, stories, stakeholders, actors, solution elements, and model relationships as relevant. Give the selected goal an **Open goal** link to its page. #627 retargets that link to the goal's Traceability tab when it lands.
- Present the existing full matrix through **Open matrix**. Reuse the current table columns, model-column visibility, and entity navigation. Keep the selected goal when returning from the matrix where practical. On narrow screens, use a stacked detail view with a clear route back to the list.
- Use the Project brief's layout, Requel theme tokens, and visible text beside color-coded status and coverage. Ensure keyboard focus and screen reader navigation work across the views, group disclosures, and matrix.

## 4. Implementation sequence

1. Coordinate the shared summary DTO and service with #615. Add or reuse the coverage-row and gap-kind mapping in Angular.
2. Add the view URL state and Coverage layout in the Traceability feature. Connect the Project brief's **View traceability** link to the default Coverage entry.
3. Rework the existing gap groups into the Gaps view. Wire Coverage drilldowns and preserve legacy links.
4. Reuse the goal trace DTO and matrix templates for the inspector and full matrix. Check responsive behavior and theme consistency.

## Verification

- Verify the aggregate and per-type counts agree with the unfiltered detail response. Include a story or use case with two findings, assistant stakeholders, constraints, refined goals, and a project without a solution model. Reuse the shared summary integration tests from #615 where available.
- Extend the Traceability Angular tests for the default view, legacy `kinds` links, per-type drilldown when two kinds apply, clear filters, a project without findings, empty counts, and distinct loading and error behavior. Verify that a failed summary request still allows navigating to the detailed views.
- Manually check Release 2.2 or equivalent sample data. Open Coverage from the Project brief, open the Use cases gaps, follow a use case, and use Back to restore the view. Select a goal and compare its linked records with the full matrix. Check both themes at desktop and narrow widths with keyboard navigation.

## Locked decisions

### At review (Ron), December 21, 2026

1. **Three views on the existing route,** chosen by `view=coverage`, `view=gaps`, or `view=goals`. Coverage is the default. A link with a `kinds` filter and no `view` opens Gaps.
2. **Coverage counts an item once; the Gaps badge counts findings.**
3. **The selected goal is in the URL as `goal=` and takes the goal's key or id.** The app writes the key (#648). An unknown value falls back to the list with nothing selected.
4. **Open matrix shows the existing matrix inside the Goal links view,** not in a dialog, with `matrix=1` in the URL so Back returns to the goal list.
5. **Open goal links to the goal's page.** #627 retargets it to that page's Traceability tab.
6. **The summary read comes from #615.** This ticket is frontend only. Its rows need not match the Project brief's order.

## Out of scope

- Any change to the gap rules or to which items are eligible.
- The matrix's columns and content.
- The Goal page (#627) and the Project brief (#615).

## Risks

- **Old links.** `kinds` links come from the Project brief, search, and bookmarks. Decision 1 keeps them working; the spec covers a `kinds` link with and without `view`.
- **Two reads on one page.** The summary and the detail load separately, so the tab badges can lag the Coverage numbers. Show badges only when detail has loaded, as section 1 says.
- **If #615 slips,** this ticket carries the summary read and its `mvn clean verify` gate.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| Coverage is the default; All checked items first; an item with several gaps counted once | Specs for the default view and counts; the comparison with the unfiltered detail response |
| View gaps opens Gaps filtered to the type with sections expanded; View all gaps clears it; `kinds` links still work | Drilldown specs, including a type with two kinds; legacy link specs |
| Gaps groups by missing link, with type filters and name or key search; several findings per item stay visible | Gaps specs for filters, search, and an item with two findings |
| Goal links shows each goal's status and references; Open matrix brings up the matrix; a link can select a goal | Goal list, selection by `goal=`, and matrix specs |
| Coverage and the brief use the same summary; empty, loading, and error states differ; keyboard, themes, narrow layouts | Summary failure spec; the manual pass from the Project brief |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #615, which lands the summary read, and #643.
- **Hands off to:** #627 links to `view=goals&goal=<goal key>` and receives the **Open goal** link.
- **Touches:** Frontend only when #615 has landed the summary read. If this ticket goes first it carries the read and the `mvn clean verify` gate.
- **Existing Playwright coverage to update in the same PR:** `traceability-497`, `traceability-586`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
