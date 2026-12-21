# Release Plan — Requel 2.3

Branch `release/2.3`, cut from `master` after `v2.2.0`, version `2.3.0-dev`. Milestone `v2.3`,
board "Requel 2.3". Release issue #624. Process: `doc/guides/RELEASE_PROCESS.md`. Each ticket
follows the lifecycle in `CLAUDE.md`: review, plan, branch from `release/2.3`, verify, one PR,
retro.

## Summary

This plan covers 26 delivery tickets through #643 and the #606 UI library spike. Issue #624
tracks the release. The planned work totals 178 provisional points, including the spike.
Confirm estimates during ticket review and use actual throughput to decide which delivery
tickets fit the release.

2.3 has two themes:

- **The UI library.** The #606 spike selected Optimus UI for Angular 22. Issue #643 delivers the
  upgrade with OpenNG themes and icons. The decision and comparison are in
  [606-primeng-spike-findings.md](606-primeng-spike-findings.md).
- **User experience.** Twenty-two redesigns have approved mockups. The latest tickets cover
  References (#640), Admin and My account (#641), and sign-in and password changes (#642).
  The three follow-ons from the 2.2 release candidates stay in Phase 2 (#610, #611, and #613).

The library move comes first. Backend follow-ons can run alongside it. Start the redesigns with
the Project brief because #617, #619, #622, and #640 link from it or share its summary. Bring in
Browse and Find early so the other redesigns can use its shared list and search patterns.

## Order

### Phase 1 — the UI library

| # | Issue | Size | Notes |
|---|---|---|---|
| 1 | #606 Compare Optimus UI and Angular Material | 2 *est.* | Spike complete. Both prototypes passed the six design checks. Optimus also passed all 1,840 frontend tests on Angular 22. |
| 2 | #643 Upgrade Requel to Angular 22 and Optimus UI | 4 *est.* | Adopt the OpenNG theme and icons, update Playwright locators, and run the Spring-backed suite and packaged-app visual review. Plan on `643-angular-22-optimus-migration`. |

### Phase 2 — model and backend follow-ons

The backend follow-ons can run alongside #643. Complete #611 before the Model page redesign (#621).

| # | Issue | Size | Notes |
|---|---|---|---|
| 3 | #611 Actors that are systems, drawn as external software systems in C4 | 5 *est.* | Migration, `project.xsd`, and a Web Application domain version 4. Before #621, so the diagram redesign styles external systems from the start. |
| 4 | #613 Merge all on a step-sequence issue | 5 *est.* | New position type, resolve command, migration, and `project.xsd` with a round-trip test. Split from #609. |
| 5 | #610 Restore a baseline over its project | 5 *est.* | Replaces a project's content in one transaction: MySQL IT (Testcontainers), and grep the e2e log for lock waits. New `PRE_RESTORE` trigger. |

### Phase 3 — redesigns

Each redesign has approved mockups on its issue. The issue plans specify the existing destinations,
deep links, and permissions to preserve. Start shared UI work from the #643 migration.

| # | Issue | Size | Notes |
|---|---|---|---|
| 6 | #615 Project overview as a Project brief | 5 *est.* | First: it adds the shared traceability coverage summary that #617 reuses, and the Project tools entries that #619 adds to. |
| 7 | #632 Browse and Find | 8 *est.* | Establish shared list and search patterns early, before adopting them across the redesigned pages. Plan on `632-browse-and-find`. |
| 8 | #617 Traceability: Coverage, Gaps, Goal links | 5 *est.* | Uses #615's coverage summary. The existing `kinds` links and the matrix stay reachable. |
| 9 | #622 Open Issues with inline discussions | 5 *est.* | Needs #615's **Requires resolution** link. Bulk actions and their confirmations keep working while a discussion is open. |
| 10 | #625 Use Case page around scenarios | 8 *est.* | Scenario reader with Steps and Diagram, plus Traceability, Actors, and Notes & issues. Edit and return to the same scenario and step. Plan committed on `625-use-case-scenario-reader` in `doc/work/2.3/625-use-case-scenario-reader-plan.md`. |
| 11 | #619 New project wizard and requirements import | 8 *est.* | A starting-point step, one shared review for new and existing projects, and a create action that leaves a usable project if its follow-up fails. After #615, which adds the Project tools entry points. |
| 12 | #621 Model page around the C4 diagram | 8 *est.* | After #611. Selection mapped between diagram nodes and the tree, with Mermaid in strict mode. Keeps the Structurizr and Mermaid pipeline. |
| 13 | #626 Prose-first Story page | 5 *est.* | Readable prose for viewers and the multiline form for editors. Traceability lists goals served, use cases that use the story, and linked scenarios. Plan committed on `626-story-prose-workspace`. |
| 14 | #627 Goal page around the goal statement | 5 *est.* | Goal reader and editor, related-goal list and graph, and direct references. Coordinate the project-to-goal Traceability link with #617. Include long goal names in verification. Plan committed on `627-goal-page-redesign`. |
| 15 | #628 Scenarios and Steps | 8 *est.* | Coordinate the handoff with #625. Cover reusing project steps, editing a shared step, and making a copy for one scenario. Plan on `628-scenario-steps-redesign`. |
| 16 | #630 Actors | 5 *est.* | Actor details and project references, with the shared directory pattern from #632. Plan on `630-actor-page-redesign`. |
| 17 | #631 Stakeholders | 8 *est.* | Linked project users, stakeholders without accounts, project access, and linked goals. Plan on `631-stakeholder-page-redesign`. |
| 18 | #633 Glossary | 8 *est.* | Preferred terms, alternate names, usage, and review before bulk replacement. Apply #632 to the list. Plan on `633-glossary-redesign`. |
| 19 | #634 Dictionary | 3 *est.* | Accepted spellings and ignored findings, with the scope of each action visible. Plan on `634-dictionary-redesign`. |
| 20 | #635 Baseline History | 5 *est.* | Newest-first history and clearer compare setup. Restore over the current project remains in #610. Plan on `635-baseline-history-redesign`. |
| 21 | #636 Reports | 5 *est.* | Report descriptions, extensions, one-click download, and a shared drawer for parameterized reports. Plan on `636-reports-redesign`. |
| 22 | #637 Domains | 21 *est.* | Shared domain preview, add and update flows, versioned authoring, and open-text question review. Coordinate entry points with #615 and #619 and question review with #622. Plan on `637-domains-redesign`. |
| 23 | #638 Assistants and AI definitions | 13 *est.* | Project defaults, one-time check selection through the server queue, definition inheritance and comparison, and AI data handling. Plan on `638-assistants-ai-definitions`. |
| 24 | #639 Consistency review | 8 *est.* | Whole-project review from Project tools, scoped entry points from #625 and #627, server scope preview, exact-run tracking, and grouped shared issues. Reuse #638 for the AI data-handling link. Plan on `639-consistency-review`. |
| 25 | #640 References | 5 *est.* | Open from Project tools (#615). Use the #632 list pattern for sources, with derived and citing items, source fragments, and precedence. Plan on `640-references-redesign`. |
| 26 | #641 Admin and My account | 8 *est.* | Use #632 for Users, Tags, and Organizations and reuse #638 for organization definitions. Cover Maintenance repair scope, personal preferences, and API access. Plan on `641-admin-account-redesign`. |
| 27 | #642 Sign-in and password change | 3 *est.* | Share the responsive sign-in and password-change layout. Improve retry and connect the voluntary password-change flow to My account (#641). Plan on `642-sign-in-redesign`. |

## Scope

| Work | Provisional points |
|---|---:|
| Phase 1 UI library, including the completed spike | 6 |
| Phase 2 model and backend follow-ons | 15 |
| Phase 3 filed redesigns | 157 |
| **Total planned work** | **178** |

References, Admin and My account, and sign-in add 16 provisional points. Domains (#637) accounts
for 21 points because it includes versioned authoring, XML compatibility, new bundle item types,
and open-text answers. Assistants (#638) includes server-side selection in queued jobs and
definition comparison. Consistency review (#639) includes the scope preview and job and finding
links across three entry points.

Use delivery capacity to select the release scope. Keep linked tickets together where a workflow
depends on both, and reserve time for release candidate findings.

## Decisions needed before the ticket starts

| Issue | Decision |
|---|---|
| #611 | A System actor as a step's or use case's actor (proposed: yes); whether "Propose a model" suggests the kind; the field's name |
| #613 | How the position stores its merges: a child table, or ordered columns on one row |
| #610 | What's kept from now (stakeholders, organization, definitions, dictionary, ignored findings); new rows or matching by key; the permission; cancelling running work |
| #615 | Whether the coverage summary is a new read (shared with #617) or computed in the page from the traceability read |
| #619 | Whether XML project import moves into the wizard's starting points or stays where it is; how a failed follow-up is retried |
| #621 | How a diagram node maps to its model item when a name repeats across views |
| #622 | Whether the inline discussion reuses the annotations read or gets a lighter one |
| #625 | How the use case, scenario, view and step travel to the scenario editor and back: route parameters or navigation state that survives a reload |

## Release mechanics

- **Migrations:** planned work takes the next integer after `V59` on `release/2.3`. A 2.2.x
  hotfix that needs one takes `V59.1` on `master`.
- **Hotfixes during 2.3:** branch from `master`, then merge `master` forward into `release/2.3`
  with a merge commit (`RELEASE_PROCESS.md`, "Forward merges").
- **Release candidates:** `2.3.0-rc1` once every issue is closed or moved. Acceptance findings go
  in one ticket per rc. Retake the guide screenshots on the last rc.
- **Promotion:** `release/2.3` merges into `master` with a merge commit at `2.3.0`.
- **Release issue:** #624 tracks the checklist and carries the version-bump commits.
