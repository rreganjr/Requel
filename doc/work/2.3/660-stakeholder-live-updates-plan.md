# #660 Live updates on an open stakeholder page

https://github.com/rreganjr/Requel/issues/660

Branch `660-stakeholder-live-updates` from `release/2.3`, PR to `release/2.3`. Size 2. No migration.

## Summary

An open stakeholder page doesn't hear about changes made in another session. It subscribes to
`Stakeholder:<id>`, which is also the name the server publishes under, but the access check refuses
that name.

## What the review found

- **The refusal.** `ProjectStreamTargetAccess` looks the type up in the annotatable registry. The
  registry has `UserStakeholder` and `NonUserStakeholder`, and no `Stakeholder`, so the answer is 403.
- **A second name on the way out.** `UpsertFromSource` publishes the type on the source link, which is
  `NonUserStakeholder`. No page listens for that, so the page would still miss a change made that way.
- **Code that had never run.** With no updates arriving, two faults in the page went unseen:
  - **Reload** on the banner left ticked permissions unsaved, and unsaved changes keep new values out,
    so it reloaded nothing.
  - Opening another stakeholder in the same page kept following the first one.

## Decisions

1. **The server accepts `Stakeholder` for either kind.** The page is the same with or without an
   account, and the page and `StakeholderDto` already use that name. The two kinds stay accepted.
2. **`UpsertFromSource` publishes `Stakeholder`** for a stakeholder.
3. **The test reads the types from the Angular sources.** A list kept by hand would have missed this
   one. It also fails when a page passes something other than a literal type, since it couldn't read it.
4. **The page itself changes as little as possible,** because #631 rebuilds it.

## Test plan

- **`ProjectStreamTargetAccessTest`:** both kinds, for a member and a stranger, and a missing one.
- **`StreamAccessIT`:** every type passed to `addSubscription` under `requel-angular/src/app`, against
  the real security chain and database: 200 for a member, 403 for an outsider.
- **`CommandEventPublisherTargetsTest`:** the name an upsert is published under.
- **`stakeholder-editor.spec.ts`:** a change shown, unsaved changes kept, Reload, and following the
  stakeholder on the page.
- **`sse-refresh.e2e.ts`:** one session changes a stakeholder and another sees it, for both kinds, once
  with unsaved changes on the page.
- `mvn clean verify`, and the frontend gates.

## Out of scope

- The page's design, and what a save does after a change it was warned about (#631).
- Announcing a deleted item. The server doesn't publish deletes for any type.

## AC mapping

| Acceptance criterion | Covered by |
|---|---|
| Whoever can read the project can subscribe, for either kind, and nobody else | Decision 1; `ProjectStreamTargetAccessTest`, `StreamAccessIT` |
| An open page shows a change, or keeps unsaved changes and says so | Decisions 2 and 4; `stakeholder-editor.spec.ts`, `sse-refresh.e2e.ts` |
| A test checks every type the editors subscribe to | Decision 3; `StreamAccessIT` |
| A Playwright test with two sessions | `sse-refresh.e2e.ts` |
