# #678 Sidebar: make Maximum projects and Hide inactive projects work

https://github.com/rreganjr/Requel/issues/678

Branch `678-sidebar-projects` from `release/2.3`, PR to `release/2.3`. Size 3. No migration. Built on top
of #630 and #633, which change `ProjectQueryController` and `ProjectCommandRegistrar` too.

## Summary

**My account › Preferences** saves two sidebar settings that nothing reads. The project list gets the
date each project last changed, and the sidebar uses it with the two settings.

## Decided in the release plan

1. The defaults stay at 10 projects and 3 months.
2. The sidebar sorts by latest activity. The project list page stays sorted by name.
3. Every change counts as activity. The rule about item types a user can't see leaves the design guide.

## What the review found

- **The project's version would have changed with every command.** `ProjectFingerprint` hashes the
  project summary, so a new field there gives a new version to a project whose content is the same,
  and the daily baseline would never find a project unchanged. It leaves `lastActivityAt` out.
- **The CLI can't write an `Instant`.** Its JSON mapper has no Java time support and falls back to
  `toString()`, so `requel projects --output json` would have stopped being JSON. The field is a `Date`,
  as on `BaselineDto` and `ReviewDto`, written as text.
- **An import counts as activity by itself.** `ImportProject` is audited with the new project's id, so
  the dates in the file don't matter.
- **The order of a change and its event is right already.** The audit row is saved before the event
  that tells the sidebars to load the list again.
- **The audit log keeps whole seconds on MySQL.** Two projects changed in the same second are in name
  order.

## Contract

`ProjectDto.lastActivityAt`, on `GET /api/projects`, `GET /api/projects/{name}` and the gateway's reads of
them: when anyone last changed the project through the API, or when it was created if nobody has. A
command's result doesn't have it, as with `canDelete`.

## Decisions made while building

1. **The open project is on top of the maximum,** in its place in the order. Counting it would push
   another project out each time an older one is opened.
2. **A project whose date isn't known is listed last and not hidden.** The created date can be empty in
   the database, and then nothing says that the project is inactive.
3. **When every project is inactive,** the tree says "No recently changed projects" above **Show all**.
4. **The tree waits for the settings** and uses the defaults if they can't be read, so it doesn't show
   other projects first, or use the settings of whoever was signed in before.
5. **Only the latest answer to the project list is used.** Changes close together load it more than once,
   and an earlier answer arriving last would undo the order.

## Test plan

- **`ProjectActivityIT`, and on MySQL 8.4 `ProjectActivityMySqlIT`:** a change by someone else, a project
  with no commands, one just imported from a file with old dates, one query for the list however many
  projects, and the project's version after a command that changes nothing.
- **`ProjectQueryControllerTest`, `QueryCommandsTest`:** the list's fields, and the CLI's JSON.
- **`sidebar-projects.spec.ts`:** order, maximum, each staleness setting at its limit, the open project.
- **`sidebar-nav.spec.ts`:** **Show all**, a saved setting, the open project, an answer that arrives late.
- **`sidebar-projects-678.e2e.ts`:** the maximum, **Show all**, a change by someone else, the open
  project, a changed preference, an inactive project, and the defaults.
- `mvn clean verify`, and the frontend gates.

## Out of scope

- Unread responses in the sidebar (design guide 3.2.2).
- The user guide, which #683 updates.

## AC mapping

| Acceptance criterion | Covered by |
|---|---|
| Maximum of 2 with five projects, and **Show all (5)** | `sidebar-nav.spec.ts`, `sidebar-projects-678.e2e.ts` |
| An inactive project is left out, and isn't with **Always show** | `sidebar-projects.spec.ts`, `sidebar-projects-678.e2e.ts` |
| A change moves a project to the top, also someone else's | `ProjectActivityIT`, `sidebar-projects-678.e2e.ts` |
| An open project stays | `sidebar-nav.spec.ts`, `sidebar-projects-678.e2e.ts` |
| Restoring the defaults brings back 10 and 3 months | `sidebar-projects-678.e2e.ts` |
| One more query, however many projects | `ProjectActivityIT` |
| Integration and Playwright tests | `ProjectActivityIT`, `sidebar-projects-678.e2e.ts` |
