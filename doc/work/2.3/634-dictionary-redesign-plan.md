# #634 Dictionary redesign implementation plan

https://github.com/rreganjr/Requel/issues/634

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are attached to the issue and available locally in `tmp/glossary-dictionary-ux/`.

## Summary

Put the project's spell-check word list and assistant finding exceptions in separate tabs on the existing Dictionary page. Explain the scope of each action where the user makes the change.

| View | Mockup |
| --- | --- |
| Accepted words with separate filter and add controls | `05-dictionary-accepted-words.png` |
| Ignored findings with item context and a visible Stop ignoring action | `06-dictionary-ignored-findings.png` |

## 1. Dictionary layout and data

- Keep `/projects/:name/dictionary` and its navigation links. Update `ProjectDictionaryComponent` to open **Accepted words** by default with **Ignored findings** next to it. Give each tab its own filter state, loading and retry feedback, empty state, and no-match message. Show the total count in the tab and a filtered count in its list when a filter is active. Keep the common list controls consistent with #632.
- Keep the existing project reads in `DictionaryService`. Load the two lists independently so an error in one leaves the other usable. Refresh the affected list and count after a successful change. Scope asynchronous results and writes to the project that opened them so switching projects clears old data and pending UI state.

## 2. Accepted words

- Reuse `DictionaryWordListComponent` for the project. Use **Filter words** to narrow the list and **Add word** to submit a spelling. Keep the current single-token and length validation, duplicate feedback, and successful input reset. Show **Remove** beside each word and retain confirmation.
- Use the existing project add and delete commands and the current `Project[Edit]` gate. Preserve **Add to Dictionary** from a finding and the current distinction between accepting a spelling for future checks and rechecking previously analyzed text. Keep the existing installation-wide Dictionary behavior and permissions where it shares the list component.

## 3. Ignored findings

- Use `IgnoredFindingListComponent` to show the ignored wording, finding type, linked item and field where available, and who ignored it. Use the existing finding-type display labels and entity route helper. Filter by wording, item, or person, with a separate finding-type filter. Handle existing records with missing text, field, actor, or a missing item route.
- Keep the visible **Stop ignoring** action and confirmation under `Project[Edit]`. Reuse `DeleteIgnoredFinding` and explain that the affected item is rechecked and the finding may return if it still applies. Keep the current item and field scope for ordinary ignores.
- Adjust the mockup copy for glossary candidates. The existing `glossary-term` ignore applies across the project (#268). Show this scope on those rows and in confirmation. Stopping one clears matching ignores across the project and queues reanalysis of the selected item. Other affected items can flag the wording on their next analysis. Refresh the entire ignored list after success so every cleared row and the count update together.
- Prevent repeat submission while the action is pending. On failure, retain the row and filters and surface the error where the user can retry.

## Verification

- Open Dictionary as an editor and as a project reader. Check the default tab, counts, text and type filters, empty and no-match states, keyboard controls, and a narrow layout. Simulate a load failure in either tab and verify the other remains usable.
- Add a valid spelling and exercise duplicate, whitespace, and length validation. Cancel and confirm removal. Resolve an **Add to Dictionary** finding and verify the spelling appears in this project. Recheck the installation-wide admin Dictionary flow.
- Stop ignoring one item-specific finding while the same wording is ignored on another item or field. Verify only the selected ignore is removed, the affected item is rechecked, and failure leaves the row and filters in place.
- Stop ignoring a project-wide glossary candidate with matching rows on multiple items. Verify the confirmation explains the project scope, all matching rows and the count refresh, unrelated ignores remain, and the selected item is rechecked. Use the existing `DeleteIgnoredFindingCommandImplTest` coverage as the server regression baseline.

## Locked decisions

### At review (Ron), December 21, 2026

1. **Two tabs chosen by `tab=`:** Accepted words (the default) and Ignored findings. Each shows its count and says where its entries apply.
2. **Accepted words has a filter and a separate add input.** Add and remove use the existing commands under `Project[Edit]`, with the existing validation and a confirmation on remove.
3. **Stop ignoring removes one ignore and rechecks the affected item,** under `Project[Edit]`, with a confirmation that says the finding may return.
4. **A glossary-candidate ignore is project-wide (#268).** Its row and its confirmation say so. Stopping one clears the matching ignores across the project and refreshes the whole list. This differs from the mockup's copy, which describes item-level ignores only.
5. **The two lists load separately,** so a failure in one leaves the other usable.
6. **Users without `Project[Edit]` can read both lists.** The installation-wide admin dictionary keeps its own controls and permissions.
7. **Frontend only.**

## Out of scope

- The installation-wide dictionary beyond keeping it working where it shares the list component.
- Changing what a spelling check or an ignore means.
- Bulk removal of words or ignores.

## Risks

- **The shared word list component** serves the project page and the admin page. Changes for one must not alter the other; the verification rechecks the admin flow.
- **Project-wide and item-level ignores look alike in one table.** Decision 4's scope label is what keeps a user from clearing more than they meant to.
- **Older ignore records** can lack text, field, actor, or a route. Render them without those cells, not as errors.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| Dictionary opens on Accepted words, with a separate Ignored findings tab; each shows its count and scope | Default tab and count specs |
| Accepted words has a filter and a single-word input; add and remove with confirmation; validation, duplicates, and Add to Dictionary from a finding | Add, duplicate, whitespace, length, and remove specs; resolving an Add to Dictionary finding |
| Ignored findings filters by text and type and shows wording, type, item and field, and who ignored it, with a link | Filter specs; records with missing fields |
| Stop ignoring removes the ignore, rechecks the item, updates the list and count, and reports failures | Item-level and project-wide stop-ignoring tests; failure leaves the row and filters |
| Readers can read both lists; the admin dictionary keeps working | Reader spec; the admin dictionary recheck |
| Keyboard and narrow layouts; empty, no-match, and failed states differ | State specs; a load failure in either tab |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #632 (common list controls) and #643.
- **Hands off to:** None.
- **Touches:** Frontend only.
- **Existing Playwright coverage to update in the same PR:** `dictionary`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
