# #622 Open Issues inline discussion implementation plan

https://github.com/rreganjr/Requel/issues/622

Target release **2.3**. The approved design is `tmp/open-issues-ux/02-open-issues-bulk-table.png`. It shows a required discussion open while two spelling findings remain selected for a bulk action.

## 1. Make the table the Open Issues landing

- Keep `/projects/:name/open-issues`. Default to **All issues**, with **Requires resolution** and **Advisory** filters on the same table. Show project-wide open and required counts before applying table filters. Use `mustBeResolved` for these scopes and keep severity and freshness independent. An advisory finding can still have high severity or may no longer apply.
- Lead with **Issue**, then **Project item**, **Severity**, **Resolution**, and the **Open issue** disclosure. Keep the project item name linked to its existing destination and show its type below it. Reuse the existing severity labels, search, and **Hide stale** control, and add the **Item type** filter from the mockup. Preserve the severity-first, fresh-before-stale default order and page size.
- Use the URL query parameter `scope=required` for the required filter and `scope=advisory` for the advisory one. Accept `issue=<issue id>` to open the table with that issue's discussion expanded, clearing any filter that would hide it. #639's result links and #637's domain-question links use it. Point the overview's blocking-issue action and the required count in the #615 Project brief to that scope. The general Open Issues link opens **All issues**. When the brief is present, use its **Needs attention** section for the link.
- Distinguish a project with no open issues from a filter with no matches. If required issues exist but filters hide them, keep the project-wide count visible and give users a way to clear the filters.

## 2. Expand the discussion inside the table

- Build on the shared list layout from #632 and the Optimus table from #643. The #606 spike verified its row expansion with selection and focus preserved. Add an opt-in expanded-row template to `AppDataTableComponent` using the table's supported expansion API. Render a sibling table row immediately under the selected issue, with a cell spanning the visible columns, including the checkbox and actions. Track the active expansion by issue ID and keep one discussion open at a time. Keep ordinary tables on their existing rendering path.
- Use a keyboard-operable **Open issue** / **Hide issue** button with `aria-expanded`, an accessible name that identifies the issue, and a reference to its panel. Keep focus on the toggle on open and close. If a bulk refresh removes the focused row, move focus to a visible table control. Use visual emphasis and text labels for the expanded row, selected rows, and argument stance in both themes.
- Reuse `AnnotationService.getAnnotations` for the expanded row's project and subject. Match the returned issue by ID. Load on expansion and guard against a late response after opening another issue, changing project, or refreshing the list. Keep loading, empty, unavailable, and retry states local to the panel so the table stays usable. If the issue was resolved or removed elsewhere, show that it is no longer open and refresh the list.
- Show issue context, positions, arguments, available author names, and the existing stance labels such as **For** and **Against**. For a finding without a discussion, show its available context and the project item link. Keep discussion edits and resolution in the existing project item view. Render the panel body through a template chosen by issue kind, so #637 can add its open-text answer review to the panel without reworking the table. Use `entityRoute` and `entityFragment` for valid destinations, including the project-level `#annotations` link.

## 3. Preserve bulk review

- Keep checkboxes, single-row expansion, search, filters, sorting, and pagination independent. Expanding or collapsing an issue leaves the checked rows and bulk toolbar in place. When the expanded issue leaves the visible page, close its panel. Keep select-all scoped to the current page and retain the existing behavior when filters or pagination change.
- Keep **Apply suggested fix**, **Set severity**, **Ignore**, **Mark advisory**, and **Clear selection** available through the existing bulk flow. Use the selected-count toolbar from the mockup, with **Ignore** and **Mark advisory** in **More actions**. Retain confirmations, per-issue outcomes, partial success feedback, and permission checks. Refresh the table and counts after a completed command. Close the panel if its issue is gone and refresh its details if the issue is still visible.

## Verification

- Extend the Open Issues component specs for scope and count rules, the required deep link, and combined search, severity, item type, and stale filters. Cover one expansion at a time, matching by issue ID, a response arriving after a row or project switch, and a deleted or resolved issue.
- Cover keyboard disclosure, focus, paging, and column span with selection enabled. Check a failed detail load can be retried while other table controls remain usable. Verify normal table consumers render as before.
- In a project with open discussions and assistant findings, select two spelling findings and expand an unchecked required issue. Read its positions and arguments, follow the project item link, and confirm expanding or collapsing the row leaves the bulk selection intact. Exercise the bulk confirmation, mixed outcomes, and refreshed counts. Check a project-level issue, a finding without positions, a read-only user, both themes, and a narrow layout.

## Locked decisions

### At review (Ron), December 21, 2026

1. **Filters are in the URL:** `scope=required` and `scope=advisory`, with All issues as the default. This ticket retargets the Project brief's blocking-issues link to `scope=required`.
2. **`issue=` opens the table with that issue's discussion expanded,** clearing any filter that would hide it. #639's results and the Domains questions (#647) link this way.
3. **One discussion is open at a time,** in a full-width row directly under its issue. Opening another closes the first.
4. **The panel is read-only for ordinary issues.** Adding positions or arguments and resolving the issue stay on the project item's page. #647 later adds answering an open-text domain question inside the panel, through the per-kind panel template.
5. **Expanding or collapsing never changes the checked rows.** Bulk actions keep their confirmations and per-issue results.
6. **Select-all stays scoped to the current page.**
7. **The inline discussion reuses the annotations read.** Frontend only. The expanded row is an opt-in on the shared table component, so other tables render as before.

## Out of scope

- Resolving an issue or editing its discussion inline.
- Any change to how severity, staleness, or "requires resolution" is computed.
- The answer review for open-text domain questions (#647).

## Risks

- **The shared table changes.** The expanded row is added to `AppDataTableComponent`, which every list uses. Keep it opt-in and add a spec that an ordinary table's markup is unchanged.
- **Expansion, selection, paging, and filtering interact.** The cases that break are a filter or page change that hides the open row, and a bulk action that removes it. Section 3 covers both; each needs a spec.
- **One read per expansion** returns all annotations for the subject, not one issue. It is fine for a click-to-open panel; do not preload it for every row.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| All issues is the default; Requires resolution and Advisory filter it; severity and resolution are separate columns; project-wide counts, search, item type, severity, and stale controls | Component specs for scope, counts, and combined filters |
| Open issue expands a full-width discussion under its row, one at a time; Hide issue collapses it; the item link opens the existing view | Expansion specs: one at a time, match by issue id, column span with selection on |
| An issue without positions is readable; a failed load can be retried; keyboard and narrow widths work | Empty and failed-load specs; keyboard disclosure and focus specs |
| Opening or closing a discussion leaves checked rows and the bulk toolbar in place; bulk actions keep confirmations and feedback | Selection-preserved specs; `bulk-issues-507.e2e.ts` |
| The brief's required-issue link opens the Requires resolution filter; the general link opens All issues | Deep link spec for `scope=required`; the Project brief link spec |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #615 (the required-issue link), #632 (shared list layout), and #643.
- **Hands off to:** #637 adds open-text answer review to the panel. #639 links to an issue with `issue=<issue id>`.
- **Touches:** Frontend only.
- **Existing Playwright coverage to update in the same PR:** `open-issues`, `bulk-issues-507`, `domain-answer-515`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
