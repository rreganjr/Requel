# Release Plan — Requel 2.4

**Draft. Planning started on January 1, 2027. The order follows that day's decisions. Everything
below is filed and on the milestone, except the user guide ticket.**

Branch `release/2.4`, cut from `master` on January 1, 2027 with this plan. Its version is still to
be set to `2.4.0-dev`. Milestone `v2.4` and board "Requel 2.4" exist. There is no release issue
yet. Process:
`doc/guides/RELEASE_PROCESS.md`. Each ticket follows the lifecycle in `CLAUDE.md`: review, plan,
branch from `release/2.4`, verify, one PR, retro.

## Summary

2.4 is about better requirements from documents and ideas. Domains that the import can use come
first, after the platform move.

- **Domains that the analysis can use (#719).** The import is given a project's domains, answers their
  questions from the document, and shows what the document leaves out. There are more domains, and
  a domain can be made from a project. Seven tickets, 31 points, filed. The draft is
  [719-domains-epic.md](719-domains-epic.md), and the trial behind it is
  [domains-trial.md](domains-trial.md).
- **Restructure before importing (#709).** A document is rewritten before it is imported: each
  statement typed by what it says, each rule stated once, the holes filled and marked. Seven
  tickets, 34 points, filed. The draft is [709-restructure-import-epic.md](709-restructure-import-epic.md).
- **Spring Boot 4.2 and Spring AI 2.1 (#705).** First, so everything else is built and tested on it.

| | Points |
|---|---:|
| #719 and its seven tickets | 31 |
| #709 and its seven tickets | 34 |
| #705, #706, #707, #708, #718 | 24 |
| **Total** | **89** |

All of it is on the `v2.4` milestone and the board. The release has no date. Every size is the
ticket's initial Story Points, and is provisional until the ticket's review.

## Order

### Phase 1 — the platform

| # | Issue | Size | Notes |
|---|---|---|---|
| 1 | #705 Move to Spring Boot 4.2 and Spring AI 2.1 | 13 | First. Spring Boot 3.5 has no free releases after June 2026. Jackson 3, Hibernate 7, Spring Security 7, Testcontainers 2. To decide at review: whether Jackson 3 is part of it or a second step behind the bridge. |

### Phase 2 — a domain says what it means, and can be made from a project

None of these touches the document import, so they run beside Phase 3. #720 goes first: the
other three build on it.

| # | Issue | Size | Notes |
|---|---|---|---|
| 2 | #720 Domains: what a domain file says is what a project gets | 5 | The two drops the trial found, in one ticket: both are in `DomainBundleCopier`. |
| 3 | #723 Domains: make or update a domain from a project | 5 | Mockups before the code. |
| 4 | #724 Domain: Gated Content Site | 3 | Its draft, `gated-content-site-domain.xml`, comes in with the ticket's branch. It is not markdown, so it takes a PR. |
| 5 | #725 Domain: Content Recommendations | 5 | |

### Phase 3 — the import uses domains

These change the same apply step and the same review, so they run one after another. #710 touches
none of that and runs beside them.

| # | Issue | Size | Notes |
|---|---|---|---|
| 6 | #718 An import can't update an item that was written in Requel | 3 | An item from a domain counts as written in Requel, so matching needs this first. |
| 7 | #711 Import: stakeholders, goal owners and system actors | 5 | Carries the failure-story fix. Proposed ahead of #721 and #722, so that a document's stakeholders and owners can be matched to a domain's. |
| 8 | #710 Import: evaluation documents and a prompt trial for restructuring | 3 | Scripts only. Its documents are what #721 and #722 are measured on, with and without a domain. Decides whether #715 goes ahead. |
| 9 | #721 Domains: the import sees the project's domains | 5 | |
| 10 | #722 Domains: answer a domain's questions from a document | 5 | |
| 11 | #726 Domains: suggest domains for a document or an idea | 3 | Mockups before the code. |

### Phase 4 — the import carries more

| # | Issue | Size | Notes |
|---|---|---|---|
| 12 | #712 Import: goal constraints and relations | 3 | |
| 13 | #713 Import: every scenario of a use case | 5 | |
| 14 | #714 Import: open questions, notes and what was left out | 5 | |

### Phase 5 — restructure

| # | Issue | Size | Notes |
|---|---|---|---|
| 15 | #715 Import: restructure a document before extracting from it | 8 | Needs #710 to #714. It is given the project's domains. |
| 16 | #716 Import: restructure from the app | 5 | Mockups before the code. |

### On their own

These depend on nothing above, and go wherever a lane is free.

| # | Issue | Size | Notes |
|---|---|---|---|
| 17 | #708 An import can be refused while another project is being checked | 1 | A project file's import loses a race and isn't tried again. |
| 18 | #706 A complex-sentence issue offers only "Ignore this word." | 2 | Existing issues need the new position too, not only new ones. |
| 19 | #707 Jump from a word issue to the word in the text | 5 | |
| 20 | The user guide for 2.4 | | Not filed. Before the release candidate. A section on domains and the import, and one on restructuring. |

## Scope

| Work | Provisional points |
|---|---:|
| Phase 1 the platform | 13 |
| Phase 2 domains | 18 |
| Phase 3 the import uses domains | 24 |
| Phase 4 the import carries more | 13 |
| Phase 5 restructure | 13 |
| On their own | 8 |
| **Total** | **89** |

Left out for now: #650 (password recovery by email) and #499 (audit log gaps). Both stay in the
backlog.

The domains epic has two more phases that are not in this total: links between domains, and more
for an organization's own domain. They need design first. See [719-domains-epic.md](719-domains-epic.md).

## Decided

| Decision | When |
|---|---|
| #705 is first. #705 to #708 are in 2.4. #650 and #499 are not. | December 31 |
| Domains that the import can use are the first priority, after the platform. | January 1 |
| #718 is in 2.4. It and #705 to #708 went on the milestone and the board that day. | January 1 |
| What an organization knows is kept as a project, and its domain is made from the project. | January 1 |
| The domains epic is filed: #719, with #720 to #726. | January 1 |
| `release/2.4` is cut from `master` with the plans. The Gated Content Site draft file waits for #724. | January 1 |

## Still open

| Decision | Notes |
|---|---|
| #711 ahead of #721 and #722 | Proposed, for the reason in its row. The other order is #718, #721, #722, then #711. |
| Set the version on `release/2.4` | `./scripts/set-version.sh 2.4.0-dev`, as a release commit under a Release 2.4.0 issue. CI runs on that push. |

## Parallel work

- **Lane A, the import:** #718, #711, #721, #722, #726, #712 to #714, then #715 and
  #716. One ticket at a time: they all change `DocumentImportService`, the extract and propose
  schemas, and the review.
- **Lane B, domains:** #720, then #723, #724 and #725. These change `DomainBundleCopier`, the domain editor,
  `doc/guides/DOMAINS.md` and the files under `domains/`.
- **Lane C, on its own:** #710 (scripts), #706, #707, #708.
- #705 comes before all three lanes.

## Release mechanics

- **Migrations:** the last one on `master` is `V66`. Planned work takes the next integer on
  `release/2.4`, and takes it when its PR is ready to merge.
- **XML formats:** links between domains would change `domain.xsd` and `doc/guides/DOMAINS.md`.
  The copier fixes change neither: the file can already say both things. A domain made from a
  project changes neither: its draft is a domain file.
- **A domain the project ships** goes in `modules/requel-app/src/main/resources/domains/`, and a
  change to one is a new version of it.
- **Release issue:** to be opened on `v2.4` with the version bump, which carries its URL.
