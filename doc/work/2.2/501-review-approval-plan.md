# #501 — Review and approval status for requirements

https://github.com/rreganjr/Requel/issues/501

Branch `501-review-approval` from `release/2.2`, PR to `release/2.2`. Size 5.

## Summary

Goals, stories, use cases, scenarios, actors and glossary terms get a review status: Draft, In
review or Approved. An approval records who approved, when, and a fingerprint of what they
approved. When the approved wording changes, the entity shows "changed since approval" until it
is approved again or edited back. Approving needs a new `Approve` permission and is refused while
a must-resolve issue on the entity is open.

Review against the tree: still needed, and the ACs stand. #525 merged first, as planned, so the
editor controls go in the shared editor shell's header once instead of eight times. The last
migration is V45, so this one is V46.

Also in this PR: the flaky Open Issues e2e (#338's severity-filter test). The CI run for #525
showed it hangs when the third click on the severity dropdown lands while the previous list is
still closing. That is a test fix, folded in here to avoid a separate CI run.

## Locked decisions

From the ticket (planning, 2026-11-16):

1. A new `Approve` permission per entity type, separate from `Edit`, assigned and granted like
   the others (#75).
2. One approver per entity. Multi-stakeholder sign-off is out of scope.
3. An open must-resolve issue on the entity blocks approval.
4. Editing approved text flags it as changed since approval. It does not reset the status.

Settled in this review:

5. **Approve works from Draft or In review.** In review is optional: an approver can approve a
   draft in one step.
6. **Existing projects:** at startup, everyone holding Project `Grant` gets `Approve` on all six
   types. New projects' creators get it automatically, since a creator gets every available
   permission. The assistant stakeholder never gets it.
7. **A scenario's fingerprint includes its steps' text, in order.** Editing a step of an approved
   scenario flags the scenario as changed. Steps have no status of their own. For a scenario,
   decision 3 also counts open must-resolve issues on its steps.
8. **All three commands are available everywhere:** the app, the gateway, MCP and the CLI. An
   agent acting as a user who holds `Approve` can approve.

Design choices (no question needed):

9. **Stored on each entity row.** Four columns go on `goals`, `stories`, `usecases`,
   `scenarios` (shared with steps, whose rows leave them null), `actors` and `terms`:
   - `review_status`;
   - `approved_by_id`;
   - `approved_at`;
   - `approval_fingerprint`.

   No separate approvals table: delete and copy keep working with nothing extra, and import and
   export read them like any other attribute.
10. **Fingerprint:** SHA-256 hex of the name and text, null read as empty, separated by `\u0000`.
    A scenario then adds `\u0000` and each step's text. Whitespace is compared exactly as stored.
11. **Changed since approval** is derived at read time: the status is Approved and the stored
    fingerprint differs from the current one. It is not stored.
12. **Copying an entity** (Copy goal and so on) starts the copy as Draft with no approval.
13. **Revoke** clears the approver, time and fingerprint and returns the entity to Draft.
14. **SetReviewStatus moves only between Draft and In review.** Setting Approved through it is
    refused with "use Approve". From Approved it is refused too: Revoke first.
15. **No analysis or assistant runs** follow a status change, since the text didn't change.

## Contract

- **Domain** (project-domain): a `ReviewStatus` enum (`Draft`, `InReview`, `Approved`) and a
  `Reviewable` interface on the six entity types, with `getReviewStatus`, `getApprovedBy`,
  `getApprovedAt`, `getApprovalFingerprint`, `reviewFingerprint()` and
  `isChangedSinceApproval()`. `StakeholderPermissionType` gains `Approve`.
- **Commands**, registered with the command factory:
  - `SetReviewStatus`: input `ReviewStatusInput(projectName, entityType, entityId,
    expectedVersion, status)`. Needs `Edit` on the type.
  - `Approve`: input `ApprovalInput(projectName, entityType, entityId, expectedVersion)`.
    Needs `Approve` on the type. If an open must-resolve issue blocks it, the error lists those
    issues.
  - `RevokeApproval`: input `ApprovalInput`. Needs `Approve` on the type.
  - All three take `entityType` as `Goal`, `Story`, `UseCase`, `Scenario`, `Actor` or
    `GlossaryTerm`. They answer 409 on a stale version, like the other edits, and return the
    entity's own DTO (`GoalDto` and so on), so the SSE refresh reaches open editors.
- **DTOs:** the six entity DTOs (list rows and detail reads) gain `review`, a `ReviewDto` with
  `status`, `approvedBy` (the approver's display name, absent when unknown), `approvedAt`,
  `changedSinceApproval` and, on the detail read, `blockingIssues`.
- **Project overview:** `ProjectDto` gains `reviewSummary`, giving per type the counts of Draft,
  In review, Approved and changed-since-approval.
- **Gateway:** the three commands are on the allowlist, with `@CommandDescription` text for the
  MCP catalog. The CLI reaches them through `requel run`.
- **XML:**
  - `abstractTextEntity` gains optional attributes `reviewStatus`, `approvedBy` (a username),
    `approvedAt` and `approvalFingerprint`, in `project.xsd` and on the entities;
  - steps never write them;
  - on import, an approver who doesn't exist on this install keeps the status, with the
    approver left unknown.
- **Migration V46:**
  - `stakeholder_permissions.permission_type` becomes `varchar(32)`, as V23 did for goal
    relations;
  - the four columns are added to the six tables. `review_status` is
    `varchar(16) NOT NULL DEFAULT 'Draft'`, which the steps' rows also get, harmlessly. The
    approver is a nullable FK to `users`;
  - existing rows become Draft.

  The `Approve` rows in `stakeholder_permissions` and the backfill (decision 6) are done by
  `StakeholderPermissionsInitializer`, like the earlier backfills, not by SQL.

## Steps

1. **Domain and persistence:**
   - `ReviewStatus`, `Reviewable`, the `Approve` permission type;
   - the fields on `AbstractTextEntity` (or a small embeddable), mapped on the six types;
   - the fingerprint (with the scenario override);
   - Copy resets the status.
2. **Migration V46** and `StakeholderPermissionsInitializer`: the six `Approve` rows and the
   Grant-holder backfill.
3. **Commands and auth:**
   - the three commands in `project-jpa`, registered in the project command registrar and
     authorized per entity type;
   - the must-resolve check uses the same query as the open-issues read (on a scenario, also
     on its steps).
4. **Reads:** the DTO fields; `reviewSummary` on the project read.
5. **Gateway, MCP and CLI:** the allowlist entries and descriptions. The MCP catalog lockstep and
   `CommandGatewayIT` pick them up.
6. **XML:** the attributes on export; reading them back through the import assemblers;
   `project.xsd`.
7. **Angular:**
   - `ReviewService`, which sends the three commands;
   - an `app-review-status` header block in the editor shell, holding:
     - the status badge;
     - Submit for review, Back to draft, Approve and Revoke, each shown by status and
       permission;
     - the approver and date;
     - a "changed since approval" badge;
     - when Approve is blocked, the button is disabled and the blocking issues are listed;
     - the editor's version is updated from the result, so the next save isn't stale;
   - the six lists get a Status column, a status filter (kept in the query params) and the
     changed badge on the row;
   - the project workspace gets a Review status card with the counts;
   - the stakeholder permission editor gets an `Approve` column, empty for types that don't
     have the permission.
8. **The e2e fix (#338):** open the severity dropdown again until the option is visible, then
   pick it.
9. **User guide:** a Review and approval section.

## Test plan

- **`ReviewApprovalIT`** (H2, over the app's command API, and once over the in-process gateway):
  - Edit without Approve can submit for review, but Approve and Revoke return 403;
  - Approve is refused while a must-resolve issue is open, and succeeds once it's resolved;
  - for a scenario, an issue on one of its steps blocks Approve;
  - editing an approved goal's text sets `changedSinceApproval`; editing it back clears it;
  - re-approving stores the new fingerprint;
  - editing a step flags its approved scenario;
  - Revoke returns the entity to Draft and clears the record;
  - a stale `expectedVersion` returns 409;
  - SetReviewStatus refuses Approved and refuses a change from Approved;
  - each of the six types once.
- **Permissions:** a startup backfill test, where a Project Grant holder gets `Approve` and a
  stakeholder with only Edit doesn't; the 403s for Approve and Revoke without `Approve` are in
  `ReviewApprovalIT`.
- **`ProjectXmlRoundTripIT`:** status, approver and fingerprint round-trip. An unknown approver
  imports with the status kept. The XSD validation covers the new attributes.
- **`ReviewApprovalMigrationMySqlIT`** (Testcontainers):
  - V46 applies with existing permission rows intact;
  - an `Approve` row can be stored;
  - existing goals read as Draft.
- **Copy:** a copied approved goal is Draft.
- **Angular:**
  - `review-status` spec: the buttons per status and permission, blocked Approve with its
    issues, the changed badge, and axe on each state;
  - the editor specs check that the shell renders the block;
  - list specs: the column and the filter;
  - workspace spec: the card counts;
  - stakeholder editor spec: the Approve column.
- **e2e `review-approval-501`:** submit a goal for review, approve it, edit its text and see
  "changed since approval", revoke it. The goals list filtered to Approved shows it while it is
  approved.

## Out of scope

From the ticket: multi-stakeholder sign-off, notifications to approvers, and status in the report
generators' output (#496, ticket markdown, HTML). Steps get no status of their own, and the steps
list (#505) doesn't show the scenario's status.

## Risks

- **Migration on large `scenarios` tables:** the `ADD COLUMN`s are instant in MySQL 8.4 for
  nullable and default columns. The enum-to-varchar change rewrites `stakeholder_permissions`,
  which is small.
- **Version churn:** every status command bumps the entity's version. An editor left open with
  unsaved edits while someone else approves gets the usual changed-elsewhere banner. That is
  correct, since the entity did change.
- **Scenario fingerprint cost:** reading `changedSinceApproval` for a scenario walks its steps.
  The scenario list already loads the steps, so the derived flag reuses them rather than
  querying per row.

## Acceptance criteria → where

| AC | Covered by |
|---|---|
| Edit but not Approve: can submit for review, 403 on Approve | `ReviewApprovalIT` |
| Approve refused while a must-resolve issue is open, succeeds once resolved | `ReviewApprovalIT` |
| Editing an approved goal shows "changed since approval"; editing back clears it | `ReviewApprovalIT`, review-status spec, e2e |
| Revoke returns to Draft and clears the record | `ReviewApprovalIT`, e2e |
| Status and approval round-trip through export and import | `ProjectXmlRoundTripIT` |
| Permission migration applies on MySQL with existing rows intact | `ReviewApprovalMigrationMySqlIT` |
