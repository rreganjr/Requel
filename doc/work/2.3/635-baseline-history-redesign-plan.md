# #635 Baseline history redesign implementation plan

https://github.com/rreganjr/Requel/issues/635

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are attached to the issue and available locally in `tmp/baseline-history-ux/`.

## Summary

Make the existing Baselines page a history of saved project versions. Show when and why each snapshot was taken, make comparison with the current project a row action, and show the direction of a comparison between two saved baselines before opening the diff.

| View | Mockup |
| --- | --- |
| Newest-first history, grouped by month | `01-baseline-history.png` |
| From and To selection with matching history rows highlighted | `02-compare-two-baselines.png` |
| Take baseline dialog with name and retention explanation | `03-take-baseline.png` |

## 1. Baseline history

- Keep `/projects/:name/baselines` and the existing project workspace link. Use **Baseline history** as the page heading and link back to the project overview. Coordinate the wording and the Project tools entry with #615.
- Update `BaselineListComponent` using the shared page, filter, and table conventions from #632. Group by calendar month in the same time zone used for row timestamps. Order newest first and retain the baseline ID as a stable tie-breaker for matching timestamps. If the list is paginated, keep the month label visible at the start of every page.
- Use `BaselineService.list` and `BaselineDto`. Show the timestamp, display name, capture reason, and creator. Render a descriptive label for an unnamed daily or before-import snapshot, and use **Requel** when there is no user. Keep the capture reason on a named automatic snapshot. Provide name and metadata filtering and **All**, **Named**, and **Unnamed** views based on whether the snapshot has a name.
- Explain that named baselines are kept until deleted and that Requel retains a limited number of unnamed automatic snapshots. Keep the existing pruning rules. Distinguish an empty history, no filter matches, and a load failure with retry. Show a filtered count when a filter is applied.

## 2. Comparison entry points

- Move **Compare with current** out of the row menu. Open the existing compare route with the baseline ID as `from` and `to=now`. Keep comparison available wherever the user has baseline read access.
- **Compare two baselines** opens a panel above history with labeled **From** and **To** selectors and highlights the corresponding visible rows. List baselines by timestamp with both name or fallback label and time so duplicate names and unnamed snapshots are distinguishable. Require two distinct baselines from the current project. Submit the IDs in the order shown and use the existing comparison route and diff service.
- Keep selector choices independent of the history filter so hiding a row leaves the chosen comparison intact. If a chosen baseline disappears after refresh, clear that choice and show a message. When a baseline is deleted or pruned before the diff loads, offer a route back to history to select another. Preserve history filter and comparison state on return using the existing route and list state patterns. Keep direct comparison links working.

## 3. Capture and existing actions

- Keep **Take baseline** visible for users with `Project[Edit]`. Open the name dialog, require a nonblank name, explain retention, and reuse the existing `CreateBaseline` command. Disable duplicate submission and keep the entered name if saving fails. On success, refresh the history, identify the newly created baseline, and provide clear feedback if the active filter hides it.
- Keep **Download XML**, **Name baseline** or **Rename**, **Restore as a new project**, and **Delete** available from the row menu as permitted today. #610 is ordered before this ticket. When it has landed, keep its **Restore over this project** action and confirmation in the same menu, and give the `PRE_RESTORE` snapshots it takes a descriptive capture reason alongside daily and before-import. Naming a daily or before-import snapshot keeps it with named baselines while preserving the original capture reason. Keep the existing confirmations and the separate create-project permission for restoring a copy.
- This ticket covers history and the entry points into the existing comparison. The restore-over-project behavior belongs to #610. This ticket keeps its action reachable. The comparison results layout and baseline storage contracts stay outside this ticket.

## Verification

- Extend the existing `baseline-list.spec.ts` and baseline browser coverage. Check month boundaries, timestamp ties, named automatic snapshots, duplicate names, filters and counts, and keyboard use in the list and dialogs. Check a narrow screen and load, empty, and no-match states.
- Compare a baseline with the current project and compare two saved versions. Verify the displayed direction matches the route, Back restores history context, and a missing or expired baseline can be replaced by a new selection.
- Take and name baselines as an editor. Exercise blank input, cancel, successful capture, and failure with the draft intact. Verify the automatic snapshot keeps its original reason after naming.
- Check baseline comparison and XML download with a project reader. Verify create, rename, delete, and restore-as-copy still follow their existing permission rules. Confirm the restore-as-copy path opens the new project.

## Locked decisions

### At review (Ron), December 21, 2026

1. **History is grouped by calendar month, newest first,** in the time zone the row timestamps use, with the baseline id breaking ties.
2. **Compare with current is a visible action on every row.** Compare two baselines opens a panel with labeled From and To selectors, and the chosen rows are highlighted when visible. The selection does not depend on the list filter.
3. **All, Named, and Unnamed views.** A named automatic snapshot keeps its original capture reason.
4. **The row menu keeps every existing action and the ones earlier tickets add:** Download XML, Name or Rename, Restore as a new project, Delete, and Restore over this project from #610. **Export history** and **Import history** from #649 sit on the page header.
5. **Capture reasons have labels:** daily, before import, and **Before restore** for #610's `PRE_RESTORE`. A baseline imported by #649 shows its original reason and the stored username when the user does not exist here.
6. **Take baseline requires a name** and explains that named baselines are not pruned.
7. **Frontend only.**

## Out of scope

- The comparison results layout.
- Restore behavior (#610) and the history archive (#649). This ticket only keeps their actions reachable.
- The pruning rules.

## Risks

- **Three tickets touch this page.** #610 and #649 add actions to the current list before this redesign. Carry each one over; decision 4 is the checklist.
- **Month grouping with pagination and filters.** Keep the month label at the top of each page, and show a filtered count.
- **A baseline pruned or deleted while selected** for comparison. Clear the choice with a message, as section 2 says.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| History is grouped by month, newest first; each row shows the baseline, when, the capture reason, and who; filter; named and unnamed distinguished; a named automatic snapshot keeps its reason | `baseline-list.spec.ts` for month boundaries, ties, named automatic snapshots, filters and counts |
| Compare with current opens the diff; Compare two baselines shows From and To and highlights rows; returning restores context | Direction matches the route; Back restores history; a missing baseline can be replaced |
| Editors take a baseline and see that a name prevents pruning; a capture refreshes the history | Blank input, cancel, success, and failure with the draft kept |
| Download, naming, deleting, and restoring as a new project stay available under existing permissions; existing compare links and the overview entry work | Reader and editor permission specs; restore-as-copy opens the new project |
| Empty, no-match, and error states differ; keyboard and narrow widths | State specs; keyboard use in the list and dialogs |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #610 (Restore over this project, `PRE_RESTORE`), #649 (export and import of the history), #632 (list layout), and #643.
- **Hands off to:** None.
- **Touches:** Frontend only.
- **Existing Playwright coverage to update in the same PR:** `baselines-500`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
