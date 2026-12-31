# #631 Stakeholders redesign implementation plan

https://github.com/rreganjr/Requel/issues/631

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are in `tmp/stakeholder-ux/`.

## Summary

Use one directory for both stakeholder types. A project user has a linked Requel account, a team assignment when applicable, and project permissions. A stakeholder without a linked account records a person or group's interests as prose. Both can have linked goals. Give project permissions a dedicated **Project access** view so administrators can see what they are changing.

| View | Mockup |
| --- | --- |
| Stakeholders directory and type filters | `01-stakeholders-directory.png` |
| Add stakeholder chooser | `02-add-stakeholder.png` |
| Linked account, contact details, and team | `03-project-user-details.png` |
| Project access and included permissions | `04-stakeholder-project-access.png` |
| Stakeholder description without a linked account | `05-stakeholder-without-account.png` |
| Linked goals for either stakeholder type | `06-stakeholder-linked-goals.png` |

## 1. Directory and creation

- Keep `/projects/:name/stakeholders` as the directory, on the shared list layout and restorable list state from #632. Show name, stakeholder type, team where applicable, and linked goal count. Use **Project user** and **No linked account** as display labels for the existing types. Keep search by name, team, and email, and add **All**, **Project users**, and **No linked account** filters. Make the filter state available when returning from a record. Keep contact values in the linked account's detail view.
- Add the goal count to the project stakeholder summary read using a project-scoped aggregate. Count distinct linked goals using the same association as the detail page. Preserve the existing summary contract through an additive field and avoid a detail request per directory row.
- **Add stakeholder** presents **Add a project user** and **Add without a linked account**. Each choice sends the user to its existing creation route and wizard. Keep the current eligibility checks for selecting a user, the team and permission inputs for project users, and the name and description inputs for the other type. Keep goal linking available in the wizard after the first save.

## 2. Details and goals

- Keep the saved stakeholder route and open **Details** by default. Reuse the shared editor shell, existing save commands, permission gates, and contextual links. Project users see the linked account, email, and phone from that account. The team is editable with the current stakeholder edit permission. Keep the username fixed on a saved record.
- Stakeholders without a linked account show their description as plain text with paragraph breaks. Open the existing name and multiline description form for editors. Keep the current source links and deletion flow available through the existing shell controls.
- **Goals** shows the same link list for both types. Keep direct goal links and the current add and remove operations under the goal edit permission. Update goal counts after a successful change and provide an empty state and load feedback.

## 3. Project access for linked users

- Move permission controls into **Project access**, available for linked project users. Provide a requirement-group filter and a way to reach the full permission catalog. Use the existing permission catalog and rules for Edit, Delete, Grant, and Approve. Show implied permissions as **Included** with the reason from the governing rule. Keep owned-delete notes, disabled-control explanations, and the existing contextual explanations for sensitive grants. Use server authorization for all permission changes.
- Scope **Save details** to the team change. The existing command leaves permissions alone when `permissionKeys` is omitted. **Save access** sends the complete permission selection, including permissions outside the active filter, and the last persisted team because the current command treats a missing team as an empty assignment. Use the saved username and record version for both operations. Derive the other tab's saved value from the persisted snapshot.
- Maintain the two drafts and mark only the successfully saved fields pristine. Keep existing dirty navigation protection, permission refresh, and version checks. On a conflict, reload the saved values and revalidate the pending edits against the latest rules before retry. Keep the form usable after a failed save and retain the user's selection for review. Verify that a partial, filtered, or stale permissions view cannot silently replace the full set of permissions.

## Verification

- Create each stakeholder type through the chooser. Verify candidate eligibility, type filters, search, linked goal counts, and opening a link directly into each available tab. Confirm the existing creation routes still work.
- Edit a project user's team while an access draft is pending, then save access while a team draft is pending. Confirm each action commits its own changes, and verify that clearing the team works through **Save details**. Exercise a failed save, version conflict, and an external update with unsaved changes.
- Filter the permission matrix and make a grant change. Verify hidden permission rows retain their saved choices, implied grants show their source, and an editor with limited authority sees the applicable restrictions. Exercise permission refresh after an authorized self-change and verify project access follows the current rules.
- Link and remove a goal for both stakeholder types, verify the count and destination, and check a reader and editor, keyboard navigation, both themes, and a narrow layout.

## Locked decisions

### At review (Ron), December 21, 2026

1. **Tabs chosen by `tab=`:** Details (the default), Project access for a linked project user only, and Goals.
2. **Display labels are Project user and No linked account** for the two existing stakeholder types. The types themselves do not change.
3. **Two separate saves.** Save details commits the team change and leaves permissions alone. Save access commits the full permission selection, including permissions hidden by the current filter, and sends the last saved team with it.
4. **Implied permissions show as Included with the reason,** from the existing permission rules. The server authorizes every permission change.
5. **A stakeholder without a linked account lands by permission** on its description: a reader sees it as static text, an editor lands on the form. A project user's Details shows the linked account, contact information, and the editable team.
6. **The goal count is an additive field on the stakeholder summary read.** Server and frontend; no migration.
7. **Stakeholder links use the stakeholder's key,** which #648 adds.

## Out of scope

- Changing the permission catalog or its rules.
- Converting a stakeholder from one type to the other.
- Creating user accounts. The installation's Users page (#641) does that.

## Risks

- **Save access must never drop a permission the filter hid.** It sends the complete selection. The test filters the matrix, changes one grant, saves, and compares every other permission with its saved value.
- **Two drafts on one record version.** Saving one tab moves the version the other tab's draft was based on. Section 3 says to reload and revalidate on conflict; the test saves each tab while the other has a pending draft.
- **Self-change.** A user editing their own access can remove the permission they are using. Keep the existing refresh and server checks, and test an authorized self-change.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| The directory shows name, type, team, and linked goal count, with search, a type filter, and Add stakeholder opening the existing wizards | Directory and chooser specs; both creation routes |
| Details opens first; project users show account, contact, and team; a stakeholder without an account has a description reader and form | Role specs for both types |
| Project access shows the matrix with filters, included permissions and their explanations; each save commits only its own change; filtering preserves hidden permissions | The two-draft tests; the filtered-matrix test; implied grant display |
| Goals links to the stakeholder's goals for either type, with add and remove and updated counts | Goal link specs for both types |
| Both creation paths, direct links, draft protection, and error feedback; keyboard and narrow widths | Failed save, version conflict, and external update specs; keyboard and narrow checks |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #632 (list layout), #643, and #648 (stakeholder keys).
- **Hands off to:** #641's user editor points administrators here for project access. #637 creates stakeholders without accounts from domain answers and follows this page's labels.
- **Tabs:** Tabs use the `tab` query parameter through the tab support the first entity-page redesign to land adds to the shared editor shell (#625 in the planned order).
- **Touches:** Backend and frontend. The additive goal count changes `modules/**`, so the gate includes `mvn clean verify`. No migration.
- **Existing Playwright coverage to update in the same PR:** `stakeholders`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
