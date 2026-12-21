# #641 Admin and My account redesign implementation plan

GitHub issue [#641](https://github.com/rreganjr/Requel/issues/641). Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are attached to the issue.

## Summary

Apply the shared Requel page, list, and form patterns to system administration and personal account settings. Make the common actions visible, give each task a clear home, and keep installation roles, project access, and personal preferences scoped to the people who manage them.

| View | Mockup |
| --- | --- |
| Users list with an explicit New user action | `01-admin-users.png` |
| User editor with Details, Roles and access, and Password | `02-admin-user-access.png` |
| Global tags and Tag categories under Tags | `03-admin-global-tags.png` |
| Tag category creation with explicit rules | `04-add-global-tag-category.png` |
| My account Profile with the password change entry point | `05-account-profile.png` |
| My account Preferences and API access navigation | `06-account-preferences.png` |
| Organizations with links to organization AI definitions | `07-admin-organizations.png` |
| Project stakeholder repair with scope and results | `08-admin-maintenance.png` |
| Confirmation for an all-projects repair | `09-admin-maintenance-confirmation.png` |

## 1. Shared navigation and page patterns

- Apply the shared Browse and Find controls from #632 to the Admin lists. Use the established page header, empty and failed-load states, row actions, form sections, and focus behavior. Build on Optimus UI, which #643 lands.
- Use one **Users** entry with **New user** on the page, and one **Tags** entry with **Global tags** and **Tag categories** tabs. Keep `/users`, `/users/:username` (including the current create entry point), `/global-tags`, and `/tag-categories` working directly. Keep Organizations, Maintenance, and Installation dictionary in Admin.
- Add **My account** to the signed-in user menu. Use `/account` for Profile, keep `/settings` opening Preferences, and give API access a direct link that checks the current permission. Keep `/change-password` working, including the forced change at sign-in. Ensure Back and direct links select the right view and preserve the authenticated shell and breadcrumbs.

## 2. Users

- Keep the name, username, email, organization, and system roles visible. Reuse the existing user search and add organization and system role filters. Make the name open the editor, and make **New user** visible without opening a menu. Restore filters when returning from an editor.
- Split the existing editor form into **Details**, **Roles and access**, and **Password**. Keep one create/save operation with the current validators and dirty-form handling. If a save finds errors on another tab, select that tab and bring its first invalid field or group into view.
- Render the actual server-provided roles and their available permissions. Preserve permission-only edits and the existing save payload. Explain that project-specific access is managed under **Stakeholders** (#631).
- Keep the administrator reset workflow for another user's password and the **Must change password at next sign-in** option. An administrator changing their own password follows the existing self-service flow that asks for the current password.

## 3. Tags

- List global tags with category and creator where available. Keep the current **New global tag** and delete operations visible in the shared list pattern. Add text filtering and a category filter that can include uncategorized tags. Keep category optional during creation.
- Give **Tag categories** its own list and a **New category** dialog. Show a slug preview using the existing normalization rules. Use a selection control for supported item types, editable chips for controlled values, and an optional color control. Explain **One value per item** and the behavior when allowed item types or controlled values are empty.
- Reuse the existing tag and category commands, validation, and installation-wide scope. Keep global tags, category definitions, and project-specific tagging behavior distinct in the UI. Keep validation and service errors where the user can resolve them, and return focus after a dialog closes.

## 4. My account

- **Profile** uses the existing self-service form for name, email, phone, and organization. Keep the username read-only, preserve the ability to select or type an organization where supported, and show a direct **Change password** link.
- **Preferences** groups the sidebar project limit and staleness threshold under **Project sidebar**. Use **Maximum projects** and **Hide inactive projects after**. Keep the existing 1–100 integer range, inactivity choices (including **Always show**), save and immediate restore-defaults behavior, and live sidebar refresh. The defaults remain 10 projects and three months.
- **API access** keeps the existing personal access token table and create, copy, revoke, and delete flows under **My account**. Show the tab and allow direct entry only when the signed-in user has `manageApiTokens`. Preserve expiry choices, the one-time token display, status and dates in the table, and deletion of expired or revoked tokens. Keep the existing server-side token authorization and owner scoping.

## 5. Organizations

- Apply Browse and Find to the existing organization directory. Provide name filtering and a visible **AI definitions** action on every row. Organization creation continues when a user or project names an organization. Explain that behavior in the list.
- Open the existing organization definitions route. Reuse the shared definitions list and editor work from #638 with the organization name and scope visible. Clarify that projects start from these definitions and can customize their own. Keep the existing organization and project inheritance, write scope, and access checks.

## 6. Maintenance

- Keep the existing **Repair project stakeholders** task in its own section. Explain that it restores missing stakeholder entries and permissions for the creators of affected projects.
- Default to **One project**. Require a project name for that scope and give it its own **Run repair** action. **All projects** is an explicit selection that opens confirmation before dispatch. Cancel returns focus without sending a command. A blank project name in the one-project flow must never dispatch an all-projects repair.
- Reuse the existing maintenance command and server authorization. Disable repeated submissions while it runs. Show the completed scope and the returned counts for projects scanned, stakeholders created, permissions granted, and projects skipped. Reset stale results when starting a new repair and keep the error near the task.

## Verification

| Acceptance area | Checks |
| --- | --- |
| Admin navigation and permissions | Visit old and new entry points directly as an administrator and as a regular user. Verify tabs, breadcrumbs, Back, and access guards. |
| Users | Search and filter, open existing users, and create a user. Save a permission-only edit, switch between editor tabs with pending edits, and verify validation is visible. Check another user's reset and the admin's own password change. |
| Tags | Create and filter tags with and without a category. Exercise slug normalization, exclusive categories, optional color, supported item types, controlled values, empty selections, and create/delete failure states. |
| My account | Update profile and both preferences, restore defaults, and verify sidebar behavior. Test direct API access with and without `manageApiTokens`. Exercise token creation and the one-time copy dialog, revoke an active token, and delete a revoked or expired token. |
| Organizations | Filter and open definitions for two organizations, including a name with spaces. Verify writes affect the selected organization and inheritance follows the existing rules. |
| Maintenance | Check a named project, blank one-project input, all-projects cancel and confirm, repeat clicks during a run, results, and failure. Assert that only explicit confirmed all-project scope reaches the command without a project name. |

Update the existing Angular component, route, and accessibility coverage for the changed flows. Verify keyboard order, dialog focus, busy and error feedback, and narrow layouts. This work is scoped to the UI and routing. The existing service and command contracts cover the proposed screens.

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #632 (list layout), #638 (definitions list and editor), and #643.
- **Hands off to:** #642 opens the voluntary password change from My account.
- **Touches:** Frontend only.
- **Existing Playwright coverage to update in the same PR:** `admin`, `account`, `settings`, `org-definitions-370`; page objects `UserEditorPage`, `SettingsPage`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** the locked decisions, out-of-scope list, risks, and a mapping from each acceptance criterion to its check, as the 2.2 plans have.
