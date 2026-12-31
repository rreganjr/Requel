# Release Plan — Requel 2.3

Branch `release/2.3`, cut from `master` after `v2.2.0`, version `2.3.0-dev`. Milestone `v2.3`,
board "Requel 2.3". Release issue #624. Process: `doc/guides/RELEASE_PROCESS.md`. Each ticket
follows the lifecycle in `CLAUDE.md`: review, plan, branch from `release/2.3`, verify, one PR,
retro.

## Summary

This plan covers 38 delivery tickets and the #606 UI library spike. Issue #624
tracks the release. The planned work totals 247 provisional points, including the spike.
All of it ships in 2.3. The release has no date and ships when the work is done. Confirm
estimates during ticket review.

2.3 has two themes:

- **The UI library.** The #606 spike selected Optimus UI for Angular 22. Issue #643 delivers the
  upgrade with OpenNG themes and icons. The decision and comparison are in
  [606-primeng-spike-findings.md](606-primeng-spike-findings.md).
- **User experience.** Twenty-two redesigns have approved mockups. Domains (#637) is an epic
  delivered by four tickets. The latest tickets cover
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
| 2 | #643 Upgrade Requel to Angular 22 and Optimus UI | 5 *est.* | Adopt the OpenNG theme and icons, update Playwright locators, and run the Spring-backed suite and packaged-app visual review. Every redesign builds on it. Plan: `643-angular-22-optimus-migration-plan.md`. |

### Phase 2 — model and backend follow-ons

The backend follow-ons can run alongside #643. Complete #611 before the Model page redesign (#621).

| # | Issue | Size | Notes |
|---|---|---|---|
| 3 | #611 Actors that are systems, drawn as external software systems in C4 | 5 *est.* | Migration, `project.xsd`, and a Web Application domain version 4. Before #621, so the diagram redesign styles external systems from the start. Plan: `611-system-actors-plan.md`. |
| 4 | #613 Merge all on a step-sequence issue | 5 *est.* | New position type, resolve command, migration, and `project.xsd` with a round-trip test. Split from #609. Plan: `613-merge-all-steps-plan.md`. |
| 5 | #610 Restore a baseline over its project | 8 *est.* | Replaces a project's content in one transaction, with stakeholders and access, organization, AI definitions, dictionary, and ignored findings each restored only when chosen: MySQL IT (Testcontainers), and grep the e2e log for lock waits. New `PRE_RESTORE` trigger, no migration. Plan: `610-restore-baseline-over-project-plan.md`. |
| 6 | #649 Export and import a project's baseline history | 5 *est.* | One archive of every baseline with its metadata, importable into the project on any instance, so the history survives a lost database or a move. Takes a migration. Independent of #635. Plan: `649-baseline-history-archive-plan.md`. |
| 7 | #648 Permanent item links by key | 8 *est.* | Item routes and reads accept a key or an id, the app's links use the key, and stakeholders and reports get keys, so a link survives export, import, and #610's restore. Takes a migration and changes `project.xsd`. Before the item-page redesigns (#625 to #633), so they build their links on keys once. Plan: `648-permanent-item-links-plan.md`. |
| 8 | #659 Edits fail as out of date while the assistants are saving findings | 3 *est.* | Bug found in #632's tests, older than 2.3. Before the item-page redesigns start at #625, so their tests don't fail on it. |

### Phase 3 — redesigns

Each redesign has approved mockups on its issue. The issue plans specify the existing destinations,
deep links, and permissions to preserve. Start shared UI work from the #643 migration.

| # | Issue | Size | Notes |
|---|---|---|---|
| 9 | #615 Project overview as a Project brief | 5 *est.* | First: it adds the shared traceability coverage summary that #617 reuses, and the Project tools entries that #619, #638, #639, and #640 retarget. Plan: `615-project-brief-plan.md`. |
| 10 | #632 Browse and Find | 8 *est.* | Establish shared list and search patterns early, before adopting them across the redesigned pages. Plan: `632-browse-and-find-plan.md`. |
| 11 | #617 Traceability: Coverage, Gaps, Goal links | 5 *est.* | Uses #615's coverage summary. The existing `kinds` links and the matrix stay reachable. Defines the `goal` link parameter #627 uses. Plan: `617-traceability-views-plan.md`. |
| 12 | #622 Open Issues with inline discussions | 5 *est.* | Needs #615's **Requires resolution** link. Bulk actions and their confirmations keep working while a discussion is open. Defines the `issue` link and the panel template #637 and #639 use. After #632. Plan: `622-open-issues-inline-discussion-plan.md`. |
| 13 | #625 Use Case page around scenarios | 8 *est.* | Scenario reader with Steps and Diagram, plus Traceability, Actors, and Notes & issues. Edit and return to the same scenario and step. Adds tab support to the shared editor shell. The Review consistency action ships with #639. Plan: `625-use-case-scenario-reader-plan.md`. |
| 14 | #619 New project wizard and requirements import | 13 *est.* | A starting-point step, one shared review for new and existing projects, and a create action that leaves a usable project if its follow-up fails. After #615, which adds the Project tools entry points. Includes a server change so applying a subset keeps the remaining candidates. Plan: `619-new-project-import-redesign-plan.md`. |
| 15 | #621 Model page around the C4 diagram | 8 *est.* | After #611. Selection mapped between diagram nodes and the tree, with Mermaid in strict mode. Keeps the Structurizr and Mermaid pipeline. Plan: `621-model-workspace-plan.md`. |
| 16 | #626 Prose-first Story page | 5 *est.* | Readable prose for viewers and the multiline form for editors. Traceability lists goals served, use cases that use the story, and linked scenarios. Plan: `626-story-prose-workspace-plan.md`. |
| 17 | #627 Goal page around the goal statement | 5 *est.* | Goal reader and editor, related-goal list and graph, and direct references. Coordinate the project-to-goal Traceability link with #617. Include long goal names in verification. The Review consistency action ships with #639. Plan: `627-goal-page-redesign-plan.md`. |
| 18 | #628 Scenarios and Steps | 13 *est.* | Reuse the return context #625 adds to the scenario editor. Two new server contracts: reference-only sequence saves and the transactional copy. Cover reusing project steps, editing a shared step, and making a copy for one scenario. Plan: `628-scenario-steps-redesign-plan.md`. |
| 19 | #630 Actors | 5 *est.* | Actor details and project references, with the shared directory pattern from #632. Show the Person or System kind from #611. Plan: `630-actor-page-redesign-plan.md`. |
| 20 | #660 An open stakeholder page doesn't update when the stakeholder changes elsewhere | 2 *est.* | Bug found in #648, older than 2.3. Just before #631, which rebuilds the page. |
| 21 | #631 Stakeholders | 8 *est.* | Linked project users, stakeholders without accounts, project access, and linked goals. Plan: `631-stakeholder-page-redesign-plan.md`. |
| 22 | #633 Glossary | 8 *est.* | Preferred terms, alternate names, usage, and review before bulk replacement. Apply #632 to the list. Plan: `633-glossary-redesign-plan.md`. |
| 23 | #634 Dictionary | 3 *est.* | Accepted spellings and ignored findings, with the scope of each action visible. Plan: `634-dictionary-redesign-plan.md`. |
| 24 | #635 Baseline History | 5 *est.* | Newest-first history and clearer compare setup. Keep #610's Restore over this project action and label its `PRE_RESTORE` snapshots. Plan: `635-baseline-history-redesign-plan.md`. |
| 25 | #636 Reports | 5 *est.* | Report descriptions, extensions, one-click download, and a shared drawer for parameterized reports. Plan: `636-reports-redesign-plan.md`. |
| 26 | #637 Domains (epic) | | Delivered by the four tickets below, in this order. Overview and mockup index: `637-domains-redesign-plan.md`. |
| 27 | #644 Domains catalog, shared preview, and project domain updates | 8 *est.* | One preview for the catalog, the new-project wizard (#619), and Project tools (#615). Applied versions and update review. Plan: `644-domains-catalog-preview-plan.md`. |
| 28 | #645 Domain bundles for model elements, relationships, and stakeholders without accounts | 5 *est.* | Domain format, read models, and bundle copier. Server only. After #611. Plan: `645-domain-bundle-item-types-plan.md`. |
| 29 | #646 Author and publish domain versions in the app | 13 *est.* | Drafts, the editor for starter items and fixed questions, publish review, and option compatibility. Takes a migration. Plan: `646-domain-authoring-plan.md`. |
| 30 | #647 Open-text domain questions with answer review in Open Issues | 8 *est.* | The new question type, the answer kept on the issue, and answer review in #622's inline panel. Takes a migration and changes `project.xsd`. Plan: `647-domain-open-text-questions-plan.md`. |
| 31 | #638 Assistants and AI definitions | 13 *est.* | Project defaults, one-time check selection through the server queue, definition inheritance and comparison, and AI data handling. Plan: `638-assistants-ai-definitions-plan.md`. |
| 32 | #639 Consistency review | 8 *est.* | Whole-project review from Project tools, the Review consistency action on the Use Case (#625) and Goal (#627) pages, server scope preview, exact-run tracking, and grouped shared issues. Reuse #638 for the AI data-handling link. Plan: `639-consistency-review-plan.md`. |
| 33 | #640 References | 5 *est.* | Open from Project tools (#615). Use the #632 list pattern for sources, with derived and citing items, source fragments, and precedence. Plan: `640-references-redesign-plan.md`. |
| 34 | #641 Admin and My account | 8 *est.* | Use #632 for Users, Tags, and Organizations and reuse #638 for organization definitions. Cover Maintenance repair scope, personal preferences, and API access. Plan: `641-admin-account-redesign-plan.md`. |
| 35 | #642 Sign-in and password change | 3 *est.* | Share the responsive sign-in and password-change layout. Improve retry and connect the voluntary password-change flow to My account (#641). Plan: `642-sign-in-redesign-plan.md`. |

### Phase 4 — before the release candidate

Cleanup that needs the redesigns finished first, and #678, #688, #694 and #695, which only have to
land before #653.

| # | Issue | Size | Notes |
|---|---|---|---|
| 36 | #678 Sidebar: make Maximum projects and Hide inactive projects work | 3 *est.* | Bug found in #641, older than 2.3. Server and frontend, no migration: the project list reads each project's last activity. Any time before #653. |
| 37 | #688 An import drops the glossary links of use cases, scenarios and steps | 1 *est.* | Bug found in #633, older than 2.3. Server only, no migration. Any time before #653. |
| 38 | #655 Make headings, labels and body text consistent, and correct the design guide | 8 *est.* | After the last redesign. Correct the design guide, then move styling that pages repeat, looks and layout, into shared styles. Plan: `655-consistent-text-styles-plan.md`. |
| 39 | #694 Split `CLAUDE.md` by area and keep the Claude skills in git | 3 *est.* | Docs, scripts and one CI setting. Before #695 and #653. Plan: `694-split-claude-md-plan.md`. |
| 40 | #695 Make CI faster: start the Playwright job with the backend job, and run the backend tests in two JVMs | 2 *est.* | After #694. Before #653, which changes the same CI job. Plan: `695-faster-ci-plan.md`. |
| 41 | #653 Bring 2.3's new code back over the 80% coverage floor, and tighten the Playwright checks | 2 *est.* | Before #701. Collects the gaps from PRs that merged with `codecov/patch` red. Also records failed API calls in each Playwright test, keeps the report of a retried test, and checks the tests' types. Also fixes the glossary links of items with the same type and name, with a migration. Plan: `653-coverage-and-checks-plan.md`. |
| 42 | #701 Keep what others use when a use case is deleted, and no default project user | 2 *est.* | Bugs found in #683, older than 2.3. Server, one sample file and the install guide, no migration. Last before `2.3.0-rc1`. Plan: `701-use-case-delete-and-project-user-plan.md`. |
| 43 | #703 Fix the problems found in `2.3.0-rc1` | 2 *est.* | Answers lost, hidden or mixed up, an import refused for a new organization, new permissions given in only one project, and six smaller ones. Also Spring Boot 3.5.16. No migration. Then `2.3.0-rc2`. Plan: `703-rc1-findings-plan.md`. Tests: `624-rc1-test.md`, `624-rc2-test.md`. |
| 44 | #683 Update the user guide for 2.3 | 5 *est.* | Written after #655. Its PR stays open through the release candidates and merges with `2.3.0`, because a change to `website/` on `release/2.3` is published at once. Text, screenshots, a page for the Model page, and "What's new in 2.3". |

## Scope

| Work | Provisional points |
|---|---:|
| Phase 1 UI library, including the completed spike | 7 |
| Phase 2 model and backend follow-ons, item links, and #659 | 34 |
| Phase 3 filed redesigns, and #660 | 182 |
| Phase 4 cleanup before the release candidate, #678, #688, #694, #695, #701, #703, and the user guide | 28 |
| **Total planned work** | **251** |

References, Admin and My account, and sign-in add 16 provisional points. Domains (#637) is an epic
of four tickets totalling 34 points, so the catalog, the new bundle item types, versioned
authoring, and open-text answers each get their own PR. #619 and #628 are 13 points each
because both carry a new server contract. Assistants (#638) includes server-side selection in queued jobs and
definition comparison. Consistency review (#639) includes the scope preview and job and finding
links across three entry points.

All of this ships in one release, and the release has no date. Reserve time for release
candidate findings.

## Decisions needed before the ticket starts

None are open. Every ticket's decisions were settled at review on December 21, 2026, and are recorded in its plan.

### Decided in the plans

| Issue | Decision |
|---|---|
| #610 | Requirements content is always restored whole. Stakeholders and access, organization, AI definitions, dictionary, and ignored findings are each restored only when checked, all unchecked by default. Content returns as new rows with the baseline's keys. `Project[Delete]`. Running work is cancelled |
| #648 | Routes and item reads accept a key or an id. The app's links use the key. Stakeholders (`SH`) and reports (`RP`) get keys. A key of the wrong type redirects |
| #649 | Baseline history is a separate zip archive. Usernames are kept as text and no accounts are created. Imported automatic baselines are pruned like local ones. Import needs `Project[Edit]` |
| #611 | A System actor can be a step's or use case's actor. "Propose a model" does not set the kind. The field is `kind`, with Person and System |
| #613 | Merge all stores its merges in a child table, one row per pairwise merge, chained for three in a row, applied all or nothing |
| #615 | The coverage summary is a new read, `GET /api/projects/{name}/traceability/summary`, shared with #617 |
| #619 | XML project import stays in the sidebar. Retry needs no request identity: the wizard keeps the created project's id and reruns only the failed step. Applying a subset keeps the session through an opt-in flag, and a candidate gains an applied state |
| #621 | Diagram nodes map to model items through markers Requel generates from the `C4Workspace`, not through names. The mapping is an additive `nodes` list on the C4 view read |
| #622 | The inline discussion reuses the annotations read |
| #625 | The use case, scenario, view, and step travel in query parameters on the scenario editor URL, and #628 reuses them. A step is identified by its key, with no occurrence index |
| #628 | A row with a `stepId` and no content is a reference on the existing `EditScenario` command. Use a copy here is a new step created in the scenario save |
| #633 | `replaceTermText` takes optional expected source and destination wording, and the server refuses a stale preview |
| #639 | #639 adds the Review consistency action to the Use Case and Goal pages, because it lands after #625 and #627 |
| #615, #617 | The summary read has one row order. Each screen arranges its rows by `entityType`, and the two screens need not match |
| #646 | A domain draft is a domain XML document in a `domain_drafts` table, one per domain. Saves check the draft revision, and publishing checks the published version it started from |
| #637 | Split into four tickets: #644, #645, #646, and #647 |
| #643, #619, #628 | 5, 13, and 13 points |
| #678 | Defaults stay at 10 projects and 3 months. The sidebar sorts by latest activity, and the project list page by name. Every change counts as activity. Settled December 26, 2026 |

## Parallel work

Added December 23, 2026. #606, #611, #613, #615, #617, #632, #643, and #648 are merged, so the
table leaves them out. #610 is in progress. Check GitHub for the current state before starting a
ticket. How chats and sub-agents share the work is in `doc/guides/DEVELOPMENT_WORKFLOW.md`,
"Parallel work".

### What each remaining ticket waits for

A ticket is ready when everything in its second column is merged.

| Ticket | Waits for | Then unblocks |
|---|---|---|
| #610 Restore a baseline over its project | Nothing. In progress | #649, #635 |
| #619 New project wizard and import | Nothing | #644 |
| #621 Model page | Nothing | |
| #622 Open Issues | Nothing | #639, #647 |
| #634 Dictionary | Nothing | |
| #636 Reports | Nothing | |
| #638 Assistants and AI definitions | Nothing | #639, #641 |
| #640 References | Nothing | |
| #642 Sign-in and password change | Nothing | |
| #645 Domain bundle item types | Nothing | #646 |
| #659 Edits fail while the assistants save | Nothing | #625 |
| #660 Stakeholder page doesn't update | Nothing | #631 |
| #649 Baseline history archive | #610 | #635 |
| #625 Use Case page | #659 | #626, #628 |
| #626 Story page | #625 | #627, #630, #631, #633 |
| #628 Scenarios and Steps | #625 | |
| #627 Goal page | #626 | #639 |
| #630 Actors | #626 | |
| #631 Stakeholders | #626, #660 | #647 |
| #633 Glossary | #626 | |
| #635 Baseline History | #610, #649 | |
| #641 Admin and My account | #638 | |
| #644 Domains catalog and preview | #619 | #646 |
| #639 Consistency review | #622, #627, #638 | |
| #646 Domain authoring | #644, #645 | #647 |
| #647 Open-text domain questions | #622, #631, #646 | |
| #678 Sidebar project settings | Nothing | #653 |
| #688 Glossary links in an import | Nothing | #653 |
| #694 `CLAUDE.md` by area | Nothing | #695 |
| #695 Faster CI | #694 | #653 |
| #655 Consistent headings and text | Every redesign | #653 |
| #653 Coverage back over the floor | Everything else except #683 and #701 | #701 |
| #701 Use case delete, and the default project user | #653 | `2.3.0-rc1` |
| #703 The problems found in `2.3.0-rc1` | `2.3.0-rc1` | `2.3.0-rc2` |
| #683 User guide | #655 | `2.3.0` |

This differs from the ticket plans in three places, and this table is the later one:

- **#631 and #633 wait for #626.** Both use the tabs from #625 and the landing by permission from
  #626. Their plans list neither under "Lands after".
- **#645 does not wait for #631.** It is server only and uses none of that page's labels.
- **#649 waits for #610.** It doesn't need #610's code, but both change the baseline list,
  `BaselineDto`, and the `baselines-500` spec.

### Lanes

Each lane is one chat that takes its tickets in order. Tickets in different lanes can be built at
the same time.

| Lane | Tickets, in order | Points left |
|---|---|---:|
| Domains and import | #619, #644, #646, #647 | 42 |
| Item pages | #659, #625, #626, #627 | 18, plus #659 |
| Assistants and admin | #638, #641, #639 | 29 |
| Baselines | #610, #649, #635 | 18 |
| Any time | #645, #622, #621, #640, #636, #634, #642 | 34 |
| After #625 | #628 | 13 |
| After #626 | #660, #631, #633, #630 | 21, plus #660 |
| Any time before #653 | #678, #688 | 4 |
| Rules and CI | #694, #695 | 5 |
| Last | #655, #653, #701, #703 | |
| After #655, merged with `2.3.0` | #683 | 5 |

- **Start with #619 and #659.** #619 begins the longest chain, 42 points. #659 clears the way for
  #625, which eight other tickets wait for, directly or through another ticket.
- **Take #645 and #622 first from the "any time" lane.** #646 and #647 wait for them.
- **Three lanes at a time is a sensible limit.** Each ticket still gets its own verify run, CI run,
  and merge, one after another.

### Files that tickets in different lanes both change

These don't set an order. Whichever ticket merges second refreshes its patch first.

| File | Tickets |
|---|---|
| `project-workspace.ts`, the Project tools list and the brief's links | #619, #622, #638, #639, #640, #644 |
| `propose-model-587` Playwright spec | #619, #621 |
| `ProjectCommandRegistrar` and the gateway classes | Any ticket that adds a command or a read |
| `db/migration/` | #646, #647, #649, #653, and #619 if its review finds it needs one. `V67` is the next number, after #653's `V66` |

## Conventions the redesigns share

- **Component library:** Optimus UI from #643. Plans name its theme tokens, not PrimeNG's.
- **Page state lives in URL query parameters,** so reload, Back, and copied links agree: `tab` for the tabs of an item page; `view` for an alternate rendering of the same page (Traceability's coverage, gaps, and goals; list or graph; steps or diagram); the list query, filter, sort, and page from #632; `scope` and `issue` on Open Issues (#622); `goal` on Traceability (#617).
- **Shared shell:** #625 adds tab support to the shared editor shell and #626 adds the reader-or-form landing by permission. #627, #630, #631, and #633 reuse both.
- **Playwright:** each redesign updates the existing specs and page objects for its pages in the same PR. The per-plan closing sections list them.
- **Landing by permission:** on an item page, a user who can edit lands on the form and a user who cannot sees the static page. #626 adds the shared landing. On the Use Case page (#625) the editor's view is the reader with its edit actions, because a use case's content is its scenarios, and a user who cannot edit sees the same page without them. On a Glossary term (#633) an editor lands on the Edit term form.
- **Plans:** every plan is on `release/2.3`. A ticket branch is cut from `release/2.3` when its work starts. Each plan has its locked decisions, out-of-scope list, risks, and acceptance mapping, settled at review on December 21, 2026.

## Release mechanics

- **Migrations:** planned work takes the next integer after `V59` on `release/2.3`. A 2.2.x
  hotfix that needs one takes `V59.1` on `master`. #611, #613, #646, #647, #648, #649, and #653 need migrations. #610 does
  not: `trigger_type` is a `varchar(16)`. A ticket takes its number when its PR is ready to
  merge, not when its branch is cut.
- **XML formats:** #611, #613, #647, and #648 change `project.xsd`, each with a round-trip test.
  #611, #645, and #647 change the domain format and `doc/guides/DOMAINS.md`.
- **Hotfixes during 2.3:** branch from `master`, then merge `master` forward into `release/2.3`
  with a merge commit (`RELEASE_PROCESS.md`, "Forward merges").
- **Release candidates:** `2.3.0-rc1` once every issue except #683 is closed or moved. Acceptance
  findings go in one ticket per rc. Retake the guide screenshots on the last rc, on #683's branch.
- **Promotion:** `release/2.3` merges into `master` with a merge commit at `2.3.0`.
- **Release issue:** #624 tracks the checklist and carries the version-bump commits.
