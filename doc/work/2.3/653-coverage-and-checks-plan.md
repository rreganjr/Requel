# #653 Coverage gaps, Playwright checks and glossary links

https://github.com/rreganjr/Requel/issues/653

Branch `653-coverage-and-checks` from `release/2.3`, PR to `release/2.3`. One migration, V66. Last ticket before
`2.3.0-rc1`.

## Summary

- **Glossary links:** a term keeps every item it is linked to, also when two have the same type and name. Links that
  were lost come back. Analysis no longer fails when a term is in a system, in its relationships and in its parts.
- **Coverage:** the untested lines of 2.3 are tested, or removed where nothing used them.
- **Playwright:** each test records the API calls that failed, the job summary lists the tests that needed a retry, and
  CI checks the tests' types and missing `await`s.
- **One small text fix:** the link back to the project overview has one name on every page.

## Decisions

The developer was away, so Claude made these. Each can be changed before the merge.

1. **Items that read the same are told apart by their key, not by their id.** The issue said id. An import links an item
   before it is saved, and a restore can save in the middle of the import. An id that arrives then could change the
   order inside a sorted set, and an item that is in the set would no longer be found. This is a precaution: the restore
   tests also passed with ids. A key never changes. The import now gives an item its key before it links it.
2. **Lost links come back with a migration (V66),** not by running the analysis again. The item still has its side of the
   link, so the migration copies it. It only adds rows. 2.2.0 has model elements, so installs can have lost links.
3. **Stakeholders aren't affected.** The issue said two stakeholders can have the same name. A user's display name has
   the username in it, so they can't.
4. **Replace still leaves relationships alone.** The issue asked for both kinds to be replaced. #633 decided that a
   relationship isn't, because its name comes from its ends. Both relationships are in **Used in**.
5. **The API check only reports in CI,** as the issue says. `E2E_API_GATE=server` turns it on.
6. **The estimate stays 2** until the developer changes it. The work grew from one part to three.
7. **"Project overview" is the one name for that page.** Its link read "Project brief" on Assistants, Consistency review
   and References, and "Project overview" on Baseline history, Project Domains and in every document. Found while writing
   the user guide (#683), and fixed here because this is the last change to the app before the release candidate.

## What was wrong

### Glossary links

`ProjectOrDomainEntityComparator` compared only the description, which is the type and name. A term keeps its items in a
set sorted by it, so the second of two containers called "API" counted as already there. That has three effects:

- It was missing from **Used in**, and Replace skipped it.
- Deleting the term failed on the database's foreign key, because the item still pointed at it.
- An import or a restored baseline lost the link again.

It is in 2.2, where model elements are new.

### Analysis of a model that uses a glossary term

Linking a term to an item failed when an item it was already linked to came along as a proxy: a system that is both the
end of a linked relationship and the parent of the item being linked. `AddGlossaryTermRefererCommandImpl` merged the term
after it added the link, though the term was managed already. The merge replaced the proxy, so Hibernate deleted and
inserted that system's row, and it can't delete one row of this set (#386):

```
Unable to locate parameter `terms_referers.referer_id` for RESTRICT - DELETE : GlossaryTermImpl.referers
```

The analysis run of that item then failed, and its links were missing. This is in 2.2 too. The MySQL restore test found
it, with the items added for this ticket, and it was confirmed in the running app, before the fix and after. The migration can't bring these links
back, because neither side was saved. They come back when the project is analyzed again, or the item is edited.

### Coverage

Measured on `release/2.3` at `12e39873`, with every test, the MySQL ones too: of the 5,019 lines that 2.3 added or
changed, 4,590 are fully covered (91.5%), 283 in part, and 146 not at all.

- **#652 is the only 2.3 PR that merged with `codecov/patch` red.** Codecov has no figure for #671, #674, #675, #676,
  #689 and #697. Counting the lines each one left in the code today, the lowest of them is #675, with 84.2%.
- **Later tickets closed some of #652's gaps:** `DomainBundleCopier` is covered now, and #652 itself is at 81%.

| Gap from #652 | Now |
|---|---|
| `DomainBundleCopier`, filling in an actor | Already run by a test. A new one checks that an actor keeps its own description and kind, and gets them when blank |
| `EditActorCommandImpl`, a rename to another actor's name | Tested |
| `ActorAssembler`, a kind in the file that isn't valid | Tested |
| `ActorKind`, a null or blank kind | Tested |
| `ActorDto`, `ActorContentDto`, `EditActorInput` | Six constructors that nothing called are removed |

With this change it is 5,027 lines, of which 4,605 are fully covered (91.6%), 285 in part, and 137 not at all. Those 137
are spread over 41 files, mostly refusals and fallbacks a line or two long. They are left alone: the issue asks for no
test that is written only to run a line.

### Playwright

- `UserEditorPage.fillOrganization` used `isVisible({ timeout })`, which doesn't wait. A slow list made the test pick any
  organization.
- `change-password.e2e.ts` used Playwright's own `test`, so it had no coverage and none of the shared checks.
- A failed API call left no trace in a test that passed.
- CI kept the report only for a red run.

## Steps

1. **`ProjectOrDomainEntity.java`:** the comparator, by description, then key, then id.
2. **`GlossaryTermImports.java`:** gives an item its key before linking it.
3. **`V66__restore_glossary_links.sql`,** and **`AddGlossaryTermRefererCommandImpl.java`:** no merge of a managed term.
4. **Coverage:** the tests and removals in the table above.
5. **`e2e/fixtures/api-errors.ts`:** records `/api` calls that answer 4xx or 5xx, from the pages and from the API helper,
   and attaches them to the test. `apiErrors.expect(status, path)` says that a test provokes one.
6. **`e2e/reporters/run-summary.ts`:** writes the retried tests and the failed calls to the CI job's summary, or to the
   terminal.
7. **`ci.yml`:** the types check beside the lint, `E2E_API_GATE: report`, and the Playwright report on every run.
8. **`eslint.config.mjs`:** `no-floating-promises` for `e2e/`.
9. **`e2e/CLAUDE.md` and the root `CLAUDE.md`:** how to use these.
10. **`assistants-page.ts`, `consistency-review.ts`, `reference-list.ts`:** the link's name.

## Test plan

| Test | Shows |
|---|---|
| `SolutionElementCommandsIT.aTermKeepsItemsOfOneNameInDifferentPlaces`, on H2 and on MySQL | Two elements and two relationships are kept, both elements are replaced, and the term can be deleted |
| `SolutionElementCommandsIT.aTermLinkedToASystemCanAlsoBeLinkedToItsParts`, on H2 and on MySQL | A term is linked to a relationship, its end, and a part of that end |
| `RestoreBaselineOverProjectIT`, on H2 and on MySQL | The same after a restore, with a save between the links |
| `ProjectXmlStreamingRoundTripIT.elementsOfOneNameInDifferentPlacesRoundTrip` | The same after an export and an import, also from a file without keys |
| `ProjectOrDomainEntityComparatorTest` | The order, and that an item is still found after it is saved |
| `GlossaryLinksMigrationMySqlIT` | V66 adds the lost links and nothing else |
| `ActorCommandTest`, `ActorKindTest`, `AddDomainIT` and `actorKindsRoundTrip` | The coverage gaps above |
| `api-errors.e2e.ts` | Through the same fixtures every spec has: a failed call is attached, a provoked one isn't, and with the gate on a 5xx fails the test |
| The full Playwright suite, run locally against MySQL | The new checks work on every spec, and show what they find |

The glossary tests were also run against the old code, and failed. A file with two actors of one name, both linked to one
term, fails to import with this change as it did before it.

## What the Playwright run found

The first run of the whole suite, 369 tests against MySQL: no failure, no retry, and none of the log counts the CI job checks. The new
record listed 66 failed calls:

| Calls | What they are | Now |
|---|---|---|
| 53 | Provoked by the test, many with a mocked answer | Marked with `apiErrors.expect`, so the list is empty and a new entry means something |
| 9 | The cleanup in `form-wizard.e2e.ts` and `goals.e2e.ts`. It sent an old version, was refused, and ignored that | `deleteGoal` and `deleteStory` send no version |
| 4 | The cleanup in `use-cases.e2e.ts`, of a scenario that had gone with its use case | Removed |

None was a bug in the app. One test, in `baselines-500.e2e.ts`, needed a retry in a later run: the list from the pick
before was still closing, so its options counted too. It waits for that now.

The last run, on the finished change: 370 tests, no retry, no failed call that a test didn't expect, and the log counts
are 0 again.

## Risks

- **Migration.** It writes to `terms_referers` on every install. It adds only links the item itself has, and a second run
  would add nothing.
- **Bigger artifacts.** The Playwright report is now kept for green runs, for 14 days.
- **A test that provokes an error and doesn't say so** is listed in the summary. It doesn't fail.

## Acceptance criteria

| Criterion | Where |
|---|---|
| The known gaps are tested or removed | Coverage, above |
| Any other PR that merged red is listed, and its gaps closed the same way | There is none. The PRs without a figure are listed above |
| Tests check behavior | Each new test checks what a user or a caller gets |
| `codecov/patch` and `codecov/project` pass | On the PR |
| No `isVisible({ timeout })` in `e2e/` | `UserEditorPage.ts` was the only one |
| A 5xx is attached, and fails the test with `E2E_API_GATE=server` | `api-errors.e2e.ts` |
| A test can say it provokes an error | `apiErrors.expect` |
| `change-password.e2e.ts` uses the shared fixtures | Done |
| The summary of a green run lists retried tests, and the report can be downloaded | `run-summary.ts`, `ci.yml` |
| CI fails on a type error or a missing `await` in `e2e/` | `ci.yml`, `eslint.config.mjs` |
| The failed calls it found are fixed or filed | What the Playwright run found, above |
| A term keeps two elements, and two relationships, that read the same | `SolutionElementCommandsIT` |
| Both are in **Used in**, and Replace changes both | Both elements. Replace leaves relationships alone (decision 4) |
| Both links survive an export and an import | `ProjectXmlStreamingRoundTripIT` |
| A term can be linked to a system, its relationships and its parts | `SolutionElementCommandsIT`, `RestoreBaselineOverProjectMySqlIT` |
| A lost link comes back | V66, `GlossaryLinksMigrationMySqlIT` |

## Out of scope

- Turning on `E2E_API_GATE=server` in CI.
- Coverage of code older than 2.3.
