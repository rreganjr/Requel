# #627 Goal page redesign implementation plan

https://github.com/rreganjr/Requel/issues/627

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are in `tmp/goal-ux/`.

## Summary

The saved Goal page currently stacks the details form, relationship tables, graph, references, tags, and annotations on one page. Make the goal statement the landing view. Put the relationships and references one click away, and give the project Traceability page a direct link to the selected goal's references.

| View | Mockup |
| --- | --- |
| Goal statement for a viewer | `01-goal-overview.png` |
| Goal form for an editor | `02-goal-editor.png` |
| Related goals list with direction-specific labels | `03-goal-related-goals.png` |
| Goal graph with depth and export controls | `04-goal-related-graph.png` |
| Direct references and project Traceability link | `05-goal-traceability.png` |
| Consistency review launched from the Goal | `tmp/corpus-analysis-ux/08-goal-consistency-review.png` |

## 1. Goal landing and editing

- Keep `/projects/:name/goals/:id` as the saved Goal route. Default to **Goal**, with **Related goals**, **Traceability**, and **Notes & issues** available on the same page. Use the `tab` query parameter for tab links (`tab=related`, `tab=traceability`, `tab=notes`) and keep the existing Goals list and creation wizard routes. Reuse the shared entity editor for the breadcrumb, key, review status, and item actions.
- Use the same permission-driven landing pattern as the Story redesign in #626. With read access, show the full goal description as plain text with its paragraph breaks and tags. With edit access, open the existing name and multiline description form directly, with **Save goal** and tag management. Reuse validation, terms used, AI review, and the current save command.
- Keep unsaved changes available when switching tabs and retain the existing dirty guard when leaving the goal. Preserve the draft and retry feedback on a failed save, a version conflict, or a background update. Use the existing entity annotation UI under **Notes & issues**, including review blockers and direct annotation links.

## 2. Related goals

- Default **Related goals** to **List** with a **Graph** toggle. Combine `relationsFromThisGoal` and `relationsToThisGoal` in a compact table. Read outgoing labels with the relation type's display label and incoming labels with its inverse label. For example, the selected goal **Refines** a broader goal and is **Refined by** a more specific one. Use the existing relation-type vocabulary. Count a symmetric relation once when the same relation appears in both directions.
- Link each related goal to its page. Keep **Add relation** and existing removal rules, including read-only handling for incoming links. Use the current goal selector, relation type dialog, validation, and permissions. Refresh the list, tab count, and any open graph after a successful mutation.
- Reuse `GoalGraphComponent` and its Mermaid renderer for **Graph**. Keep the existing one-to-three relation depth and PlantUML download. Visually identify the current goal and retain the rendered edge direction and labels. Load the graph when opened, show its loading and error states within the panel, and keep the List view usable. Show a clear empty state when the goal has no related goals.

## 3. Goal traceability and project navigation

- Group the goal's direct references into **Stories**, **Use cases**, and **Other references**. Include actor and stakeholder type labels in the last group and open each available editor with the existing entity route mapping. Treat the owning project as page context. Count the references shown in the tab and give goals with no references a clear empty state.
- Reuse **Add reference** and the current reference removal flow for eligible types. Keep the editor actions permission-gated and update the visible groups after a successful change. Keep direct reference counts independent of project-wide realization and coverage calculations.
- Coordinate with #617. From the project Traceability goal view, an **Open goal** link opens the selected goal's **Traceability** tab. The **Project traceability** action opens the project view at `view=goals&goal=<goal key>`, the parameters the #617 plan defines, to restore the selection. Keep an ordinary goal link opening **Goal** and a usable project Traceability destination while the project-wide goal view is being delivered.

## 4. Consistency review entry point

- The **Review consistency** action ships with #639, which lands after this ticket and owns the shared review. This ticket leaves room for it beside the other item actions and keeps the active tab restorable from the URL. When #639 adds the action, it opens the shared review with the goal selected, the goals reachable through relationships in either direction, and eligible items that refer directly to any of those goals, using the existing server scope rules independently of the Related goals graph's display depth.
- Keep the existing **AI review** for feedback on the goal itself. The Consistency review follow-up owns the scope preview, run controls, and shared results for relationships across items. The corresponding Use Case entry point is in [#625](https://github.com/rreganjr/Requel/issues/625). Follow-up ticket: [#639](https://github.com/rreganjr/Requel/issues/639).

## Verification

- Open the same goal as a reader and as an editor. Check description paragraphs, tags, review and item actions, save validation, and the dirty-change flow across tabs, reloads, browser Back, and a concurrent update.
- Use outgoing, incoming, and symmetric relationships to verify direction, one count per relation, link navigation, and the existing add and remove rules. Toggle List and Graph, change depth, download PlantUML, and check empty and failed graph states.
- Verify the four supported add-reference types, grouping, counts, and links. Follow a goal from project Traceability into its local **Traceability** tab and back to the same goal selection. Check direct URLs, a goal without references, annotation links, keyboard focus, both themes, and a narrow layout.
- Verify the existing single-goal AI review remains available under its current rules. #639 verifies the **Review consistency** scope and the return to the active tab.

## Locked decisions

### At review (Ron), December 21, 2026

1. **Four tabs chosen by `tab=`:** Goal (the default), Related goals (`tab=related`), Traceability (`tab=traceability`), and Notes & issues (`tab=notes`).
2. **Landing by permission,** using the shared landing from #626: a reader sees the goal statement and tags, an editor lands on the form.
3. **Related goals opens on List, with Graph as `view=graph`.** The graph keeps its one-to-three depth and PlantUML download. A symmetric relation counts once.
4. **Traceability shows direct references only,** grouped as Stories, Use cases, and Other references. It does not show project-wide realization or coverage.
5. **The link back to project Traceability carries the goal's key** (`view=goals&goal=<key>`, from #617), and #617's Open goal link lands on this page's Traceability tab.
6. **The Review consistency action ships with #639.** The existing single-goal AI review stays.
7. **Frontend only.**

## Out of scope

- New relation types, or changes to the relation rules.
- Project-wide realization on the Goal page.
- The Review consistency flow (#639).

## Risks

- **Direction labels.** The same relation reads differently from each end, and a symmetric one must not appear twice. The spec uses outgoing, incoming, and symmetric relations on one goal.
- **Long goal names** in the header, the list, and the graph. The release plan asks for them in verification; include one over 150 characters.
- **Two Traceability surfaces.** The Goal page shows direct links and the project page shows coverage. Keep the labels distinct so the counts are not read as the same thing.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| Goal opens by default; readers see description and tags; editors land on the form with tags and Save goal; review, validation, dirty protection, and annotations remain | Role specs for the two landing states; the dirty-change flow across tabs and reload |
| Related goals opens in List with the label for this goal's side and a link; editors add and manage relations | Direction and count specs with outgoing, incoming, and symmetric relations |
| Graph shows the same neighborhood with the goal highlighted, depth one to three, and the PlantUML export; a failure leaves the list usable | Graph toggle, depth, download, and failed graph specs |
| Traceability lists Stories, Use cases, and Other references with types; add and remove for editors | Grouping and count specs for the four add-reference types |
| The project Traceability goal view opens this tab, and Project traceability returns to the goal | The round trip with #617, by key |
| Notes & issues, direct links, keyboard, and narrow layouts in both permission states | Annotation link, keyboard, and narrow checks |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #617 (the `goal` parameter and the Open goal link), #626 (reader or form landing), and #643.
- **Hands off to:** #639 adds the **Review consistency** action.
- **Touches:** Frontend only.
- **Existing Playwright coverage to update in the same PR:** `goals`, `goal-graph-577`, `dirty-guard`; page object `GoalEditorPage`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
