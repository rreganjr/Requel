# #632 Browse and Find implementation plan

https://github.com/rreganjr/Requel/issues/632

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are in `tmp/browse-find-ux/`.

## Summary

Requel's standard lists already share `ListPageComponent` and `AppDataTableComponent`. Use those components to give lists a consistent layout and make search scope visible. A list filter works within the current list. **Search project** opens the existing cross-type search for the current project, with a direct handoff from an empty filter result.

| View | Mockup |
| --- | --- |
| Shared list layout on Goals | `01-goals-list.png` |
| The same layout on Use Cases | `02-use-cases-list.png` |
| No matching list rows with a project search handoff | `03-list-no-matches.png` |
| Project-wide search results and return to the list | `04-project-search.png` |

## 1. Shared lists and navigation

- Standardize the layout through `ListPageComponent`, `PageHeaderComponent`, and `AppDataTableComponent`. Place the title, optional view switch, and primary action in the header. Put a single scope-specific filter, such as **Filter goals**, on the left below it and place page-specific filters alongside it. Let controls wrap at narrow widths. Build on the Optimus UI table that #643 lands. The #606 spike chose it.
- Lead each table with a real link on the item's name and a short description when the existing summary provides one. Keep each page's useful columns, sortable headers, review status, and accessible row actions. Count filtered rows before pagination and distinguish the filtered count from the page size.
- Start with Goals and Use Cases to verify the shared layout and their existing Graph and Diagram switches. Apply it to Stories, Actors, Stakeholders, Scenarios, Steps, Glossary, Reports, and Baselines where they use the shared table. Coordinate with #622 for Open Issues so selection, bulk actions, and inline discussion remain usable. Use the common page controls on custom content such as Domains and Dictionary where they fit. Embedded tables and admin lists should be able to use the shared components with their existing configurations.
- Preserve existing create and row-action permission gates. Retain existing URLs and filter parameters, including Steps' query and usage filters and the Goals and Use Cases view switches. Keep the list query, filter, sort, view, and page in restorable state so opening a record and returning brings the user back to the same place. Hold that state in URL query parameters, as the Steps list already does, so reload, Back, and copied links agree. The later list redesigns (#630, #631, #633, #635, #636, #638, #640, #641) rely on this one mechanism.

## 2. Search project

- Make **Search project** available in the shared project header when a project is selected. Identify the active project on the search page. Keep the search entry on the Project brief linked to the same route and query semantics (#615). Use the existing `ProjectSearchBoxComponent`, search service, supported types, and minimum query length.
- Distinguish an empty list, an active filter with zero matches, and a data load failure. For a nonempty local query that meets the project search length requirement, offer **Search project for “[query]”** from the zero-match state. Pass the query to the existing project search route and open **All** result types. **Clear filter** clears the text query and keeps other active filters.
- Keep project search result groups, type filters, totals, matched-text highlighting, and **Load more**. Use the existing result route mapping and issue subject links. Keep the query and result type in route state. Render result text and snippets as text with the matching segment highlighted, and ignore late responses from an earlier query or project.
- Preserve the origin when project search starts from a list. Show a contextual return link, such as **Back to Goals**, and restore that list's state. Use a valid same-project destination for the return link and support direct search URLs opened without an originating list. Keep project search under its existing project-access rules.

## Verification

- Verify Goals, Use Cases, and a specialized list with selection or multiple filters. Check the same header hierarchy, meaningful row links, permission-gated actions, alternate views, and correct result counts with sorting, filtering, and pagination.
- Open a result from a filtered list and return. Repeat from the no-match project search action and verify the same local query, filters, view, sort, and page are restored. Open direct search and list URLs and use browser Back and Forward.
- Exercise a short query, zero local matches, zero project matches, a load failure, type filters, and multiple pages of results. Open an issue result and confirm it reaches the correct subject. Verify changing project or query cannot show results from an earlier request.
- Verify keyboard navigation and focus on return, both themes, a narrow layout, and representative embedded and admin tables using the existing wrapper options.

## Locked decisions

### At review (Ron), December 21, 2026

1. **List state lives in URL query parameters:** query, filters, sort, view, and page. Reload, Back, and a copied link agree.
2. **This ticket applies the shared layout to every standard list:** Goals, Use Cases, Stories, Actors, Stakeholders, Scenarios, Steps, Glossary, Reports, and Baselines. It is layout only. New columns, counts, and filters for a list come with that list's own redesign ticket.
3. **Search project sits in the project header** on every project page, using the existing search route, service, supported types, and minimum query length. What search finds does not change.
4. **A list filter with no matches offers "Search project for …"** with the same term, when the term is long enough for project search. **Clear filter** clears the text and keeps the other filters.
5. **The return link from search is carried in the URL,** and only a path inside the same project is accepted.
6. **Row links use the item key** from #648, which lands first.
7. **Frontend only.**

## Out of scope

- The Open Issues table (#622).
- Domains and Dictionary beyond the common header and filter controls (#644, #634).
- The admin lists (#641).
- New columns, usage counts, or filters on any list.
- Any change to the search service or to what it indexes.

## Risks

- **Ten lists in one PR.** The shared components carry the change, so each list should need configuration, not a rewrite. If a list needs more than that, leave it on its current layout and note it for its redesign ticket.
- **`BaseListPage` and eleven e2e specs** select on the current list markup. They change with the layout, in this PR.
- **State in the URL and existing parameters.** Steps already keeps its filters in the URL, and Goals and Use Cases keep their view switch. Keep those parameter names so existing links still work.
- **An open redirect through the return link.** Decision 5 exists for this; the spec covers a path outside the project and an absolute URL.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| Standard lists share title and action placement, one scoped filter, and a prominent link per item; Goals and Use Cases keep their views; specialized lists keep their filters and actions | List specs for Goals, Use Cases, and one specialized list; the manual pass over all ten |
| Opening an item and returning restores query, filters, view, sort, and page; empty, no-match, and error states differ | Specs for return from an item and for the three states; direct list URLs with Back and Forward |
| Search project is in the header and searches the active project; a no-match list offers clear filter or search with the same term | Header spec; the no-match handoff spec, including a short query |
| Search shows type counts, grouped matches, highlighted text, and links; returning restores the list | Search specs for groups, type filters, Load more, late responses; the return link spec |
| Keyboard and narrow widths work; actions and results follow current permissions | Keyboard and narrow-layout checks; permission-gated action specs |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #643 and #648 (item links by key).
- **Hands off to:** #622 and every list redesign: #628 (Steps), #630, #631, #633, #634, #635, #636, #637, #638, #640, and #641.
- **Touches:** Frontend only.
- **Existing Playwright coverage to update in the same PR:** Page object `BaseListPage`, and `goals`, `use-cases`, `stories`, `actors`, `stakeholders`, `scenarios`, `step-list-505`, `terms`, `reports`, `baselines-500`, `project-search-504`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
