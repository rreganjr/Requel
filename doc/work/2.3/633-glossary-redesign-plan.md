# #633 Glossary redesign implementation plan

https://github.com/rreganjr/Requel/issues/633

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are attached to the issue and available locally in `tmp/glossary-dictionary-ux/`.

## Summary

Make Glossary a place to look up project terminology and see where it is used. Open on the definition, make the preferred name easy to find, and let editors review the items affected by a bulk wording replacement.

| View | Mockup |
| --- | --- |
| Glossary list with definitions and term filters | `01-glossary-list.png` |
| Preferred term definition and alternate names | `02-glossary-definition.png` |
| Alternate name editor and Preferred term selector | `03-glossary-edit-alternate.png` |
| Used in view with single-item replacement and bulk review | `04-glossary-usage-and-replace.png` |

## 1. Glossary list

- Keep the existing `/projects/:name/terms` route and title the page **Glossary**. Apply the shared list layout from #632 through `TermListComponent`. Use the linked term name and a short definition preview as the primary cell. Show the preferred term as a separate link for alternate names.
- Derive **Preferred term** and **Alternate name** from `canonicalTermId`. Add a term type filter alongside the existing review filter and retain search by name, definition, preferred name, key, and creator. Preserve list state when returning from a term and keep the current create and row-action permission rules.

## 2. Term reader and editor

- Keep the current saved-term and new-term links. Open a saved term on **Definition**, landing by permission. A user who cannot edit glossary terms sees the definition as a static page with its review status and links to its alternate names or preferred term (`02-glossary-definition.png`). A user who can edit lands on the **Edit term** form on the same tab, with the same links (`03-glossary-edit-alternate.png`). Put references in **Used in** and reuse existing annotation and discussion controls in **Notes & issues**. Preserve deep links to annotations and review actions as the content moves.
- Show the **Edit term** form directly to users allowed to edit glossary terms. There is no separate Edit action. Keep `TermService.saveTerm`, validation, dirty-form protection, and the existing create and delete behavior. Label the existing `canonicalTermId` selector **Preferred term**. Saving keeps the user on the form with the saved values. Preserve server rules for linking alternates and for retaining a previous name after a substantive rename, including case-only and name-collision handling.

## 3. Usage and wording replacement

- Use the term detail's `synonymUses` for project items confirmed to contain each alternate wording. Use the shared entity route helper for references and show an item label when a route is unavailable. Count unique referenced items by type and ID. An item can appear under two wordings when it contains both.
- `referers` represents linked items and can include items without a current wording match. To label a group as using the preferred term, compute those matches from linked items in the detail mapper using the same `TermTextMatcher` as alternate usage. Expose the result as additive detail data. Retain linked references without a wording match under **Other references**. Keep list summaries lightweight.
- Keep the per-item replacement action for eligible rows. **Review N replacements** opens a read-only preview of the before and after wording and the exact set of eligible project items for that alternate. Review performs no writes. On confirmation, send the reviewed type and ID pairs through `TermService.replaceTermText`. The existing command applies edits through each item's normal authorization and checks whether it still contains the old wording. Guard the confirmed source and destination wording against renames between review and submission. Add optional expected source and destination wording to the command, so the server rejects a stale preview before making any edit.
- Show applied, refused, and unchanged results using the command response, then reload **Used in**. A request in flight disables repeat submission. A failed request leaves the user on the usage view with an error and a way to review the latest state before retrying.

## Verification

- Extend the existing term list and editor tests for list filters, links, preserved list state, reader/editor permissions, tabs, narrow layouts, keyboard focus, and direct term or discussion links.
- Rename a term with earlier linked usage and verify the former name is still available as an alternate. Cover a case-only change, a conflicting name, and an alternate that has no definition.
- Check grouped usage with a linked item that contains both names and an item with an older link but neither wording. Verify group labels and unique item counts.
- Preview and cancel a bulk replacement and confirm no edits occurred. Exercise single and bulk replacement with a mix of editable items, permission changes, removed wording, and a renamed destination. Verify correct outcomes and refreshed usage. Keep the existing `GlossaryRenameApiIT` and `ReplaceTermTextIT` coverage for server behavior.

## Locked decisions

### At review (Ron), December 21, 2026

1. **Three tabs chosen by `tab=`:** Definition (the default), Used in, and Notes & issues.
2. **Landing by permission.** A user who cannot edit glossary terms sees the definition as a static page. A user who can lands on the Edit term form. There is no separate Edit action.
3. **`replaceTermText` takes the expected source and destination wording,** both optional. When they are sent and no longer match the term, the server refuses the whole request and edits nothing. A caller that omits them behaves as today.
4. **Bulk replacement is always previewed first.** The preview writes nothing. Confirming sends exactly the reviewed items.
5. **Used in groups references by the wording they use.** An item that contains both the preferred term and an alternate appears under both. Linked items with neither wording go under Other references.
6. **The preferred-wording matches are an additive field on the term detail read,** computed with the same matcher as alternate usage. Server and frontend; no migration.

## Out of scope

- Changing the rename rules, or when a previous name is kept as an alternate.
- Replacing wording in items the user cannot edit.
- The Dictionary (#634).

## Risks

- **A bulk edit across many items** is the one destructive action here. The preview, the expected wording, and the per-item authorization are the three guards; the test renames the destination between preview and confirm.
- **Matching in the detail mapper** runs over every linked item. Keep it off the list read so the Glossary list stays fast.
- **An alternate with no definition** is a normal state. The reader shows its preferred term's link, not an empty box.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| The list is titled Glossary on the #632 pattern, with definition previews, term type, review status, filters, and a link from an alternate to its preferred term | List specs for filters, links, and preserved list state |
| A term opens on Definition by permission, with preferred term or alternates as links; Used in and Notes & issues are tabs | Role specs against `02-glossary-definition.png` and `03-glossary-edit-alternate.png` |
| Used in groups by wording and links to items; an editable reference on an alternate shows the proposed wording and the single-item action | Grouping spec with an item holding both names and one with neither |
| Bulk replacement shows the change and affected items first, then applied, unchanged, and refused, and refreshes | Preview-and-cancel writes nothing; mixed-permission bulk run; the stale-preview refusal |
| Renaming keeps the previous name as an alternate where the rules allow | `GlossaryRenameApiIT`; case-only and conflicting-name cases |
| Direct links, review and discussion, keyboard, narrow layouts | Direct term and discussion links; keyboard and narrow checks |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #632 (list layout) and #643.
- **Hands off to:** None.
- **Tabs:** Tabs use the `tab` query parameter through the tab support the first entity-page redesign to land adds to the shared editor shell (#625 in the planned order).
- **Touches:** Backend and frontend. The additive preferred-wording matches on the term detail change `modules/**`, so the gate includes `mvn clean verify`. No migration.
- **Existing Playwright coverage to update in the same PR:** `terms`, `terms-used-506`; page object `TermEditorPage`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
