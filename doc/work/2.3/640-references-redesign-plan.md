# #640 References redesign implementation plan

https://github.com/rreganjr/Requel/issues/640

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are attached to the issue and available locally in `tmp/references-ux/`.

## Summary

Make **References** a Project tools destination where users can find a source, open the project items derived from or citing it, and see which source takes precedence when two disagree.

| View | Mockup |
| --- | --- |
| Searchable project References list with linked item counts | `01-project-references.png` |
| Items derived from a source, with fragments and link status | `02-items-derived-from-source.png` |
| Items citing a source and the sections they cite | `03-items-citing-source.png` |
| Pairwise precedence with the recorded explanation | `04-source-precedence.png` |

## 1. References list and navigation

- Open a project-scoped **References** page from Project tools in the Project brief (#615), at its own route (proposed `/projects/:name/references`, with the source detail beneath it). The overview has no References route today. Use the shared Browse and Find layout from #632. Show each source's title or external ID, kind, and description where available. Filter by source name, system, or external ID, with a separate source-type filter. Keep sources with zero linked items visible and distinguish empty, no-match, and failed-load states.
- Show **Derived items** and **Citing items** as counts that open the corresponding source tab. Use a stable source identity such as its system and external ID in detail links. Encode both values through the router and restore filters and focus when returning to the list.
- The current list returns link counts, and an item can have several links to different fragments of the same source. Add distinct item counts by source and relation using the pair of target type and ID. Keep existing link-count fields for API callers. Match the list counts to the readable items in the detail view, and compute the summary without a detail request per source.

## 2. Source details and linked items

- Add a project-authorized source detail read in `ProjectQueryController` and use `ProvenanceQueryService.findEntitiesBySource` for the stored source and its links. Match the source within the active project. Extend `ProvenanceService` for the Angular reads and keep the existing gateway responses available.
- Show source title, kind, system, identifier, and note when present. **Open source** uses the existing external URL convention and an accessible label. Display a recorded file path as text. Show a readable detail view when there is no locator.
- Split `DERIVED_FROM` and `CITES` into **Derived from this source** and **Cites this source**. Group links by project item within each tab, keep all recorded fragments visible, and show each derived link's import date and status where present. Use the existing `notInLatestSource` and `editedSinceIngest` flags for **Not in latest source** and **Edited after import**. Apply those flags only to derived links.
- Filter each tab by item type and use the shared entity route helper to open a Goal, Story, Use Case, Scenario, or other supported item. Use a readable item label when it has no standalone route. Keep existing item-level Sources cards and their links working.

## 3. Source precedence

- Show the recorded **Defers to** and **Takes precedence over** relationships in plain language, with links to the other sources. Keep direct edge notes available from the project's existing authority data.
- Add a project-authorized compare read that delegates to `ProvenanceQueryService.compareSources`. Give the user a selector for another source in the same project. Display the winning source where the two disagree, and show the ordered chain for an indirect relationship along with any recorded edge notes. If the server reports no precedence, say **No precedence is recorded between these sources**.
- Keep References read-only in the UI. Reuse the existing source records, authority graph, and project-access rules. Source and precedence writes continue through the existing gateway commands.

## Verification

- Check an imported document, an external issue, a path-based source, a source with no locator, and a reference with zero links. Verify filtering, Back behavior, source links, and direct detail URLs with encoded identifiers.
- Verify separate counts for derived and citing items, including two fragments linked to one item and the same item present in both tabs. Confirm grouped fragments, status flags, and links to the saved items. Exercise a deleted target and a user outside the project.
- Compare two sources with a direct relationship, two connected through an intermediate source, and two with no precedence. Reverse the comparison order and confirm it still names the same winning source. Verify any recorded note appears on the correct relationship.
- Extend the existing References and provenance coverage for the new reads and views. Check loading, empty, and error states, keyboard focus, narrow layouts, and the existing gateway read and write paths.

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #615 (Project tools), #632 (list layout), and #643.
- **Hands off to:** None.
- **Touches:** Backend and frontend. The source detail and compare reads and the distinct item counts change `modules/**`, so the gate includes `mvn clean verify`. No migration.
- **Existing Playwright coverage to update in the same PR:** None covers References today. Add one for the list, a source's two tabs, and a comparison.
- **Still to write before coding:** the locked decisions, out-of-scope list, risks, and a mapping from each acceptance criterion to its check, as the 2.2 plans have.
