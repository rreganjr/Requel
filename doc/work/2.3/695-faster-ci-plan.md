# #695 Make CI faster

https://github.com/rreganjr/Requel/issues/695

Branch `695-faster-ci` from `release/2.3`, PR to `release/2.3`. Size 2. No change to the app, no migration.

## Summary

A CI run takes about an hour. Two changes should bring it to between 25 and 35 minutes:

1. The Playwright job starts with the backend job instead of after it. This is certain: the two runs below would
   have taken 32 and 48 minutes instead of 56 and 66.
2. `requel-app`'s tests run in two JVMs at once. This is an estimate: about 8 to 14 minutes less for the backend
   job. The PR's run measures it, and it is taken out again if it doesn't pay.

The issue also asks to split Playwright into three jobs. The review found that this would not make a run any
shorter, so it is left out.

## What the review found

**Where the time goes,** from GitHub's times for two runs on December 27:

| | Run 52186237155 (PR) | Run 52186025000 (push) |
|---|---|---|
| Backend job | 31:46 | 47:50 |
| Of that, Maven | 29:02 | 43:48 |
| Of that, Angular lint and unit tests | 1:58 | 3:17 |
| Playwright job | 23:41 | 18:24 |
| Of that, the tests | 19:18 | 14:59 |
| **Whole run** | **56:07** | **66:29** |

- **The issue's times were wrong.** They came from comments in `ci.yml`: 35 minutes for Playwright, and 25 to 30
  for the backend. The backend is the slow job, by 8 to 29 minutes.
- **So a split of Playwright gains nothing.** Once both jobs start together, a run lasts as long as the backend job,
  however fast Playwright is. With two JVMs the jobs take about the same on a fast runner, and the backend is still
  the slow one otherwise. The split would add a last job, three coverage uploads to merge, and a chance that a spec
  needs data from a file in another part.
- **The backend's time is in one module.** In the developer's last local run, `requel-app` took 19 of the 20 minutes
  of tests. Half of that is 37 classes that each start their own MySQL.
- **GitHub's runner has 4 processors,** and the tests use one JVM.

**Two JVMs work, and how much they save has to be measured on GitHub.** `requel-app`'s tests ran in Claude's
workspace with one JVM and with two:

| | One JVM | Two JVMs |
|---|---|---|
| Tests | 2,254: 1,961 passed, 293 skipped | The same, test for test |
| Lines covered, of 46,164 in all modules | 36,658 (79.41%) | 36,650 (79.39%) |
| Time | 18:30 | 17:33 |

The 293 are 263 MySQL tests, which need Docker, and 30 that are always skipped. A few lines run only when the tests happen to leave certain rows
behind, so the coverage can move by that much. The time hardly changes because that workspace has 2 processors, and
one JVM keeps 1.6 of them busy. Two JVMs keep both full and do about a quarter more work, because each starts its own
Spring contexts. On 4 processors that comes to about a third less time.

## Decisions

1. **Playwright isn't split.** If it becomes the slow job later, the design is in the issue.
2. **Two JVMs, only in `requel-app`,** set by a `forkCount` property in its `pom.xml`. The other modules' tests take
   seconds. It should also make a local `mvn clean verify` faster. `-DforkCount=1` puts it back for one run.
   **It stays only if it saves at least 5 minutes on GitHub.** Runners differ in speed by half, so compare Maven's
   time with the time of the Angular unit tests in the same run: 14.8 and 13.3 times as long in the two runs above.
3. **Not two backend jobs.** Splitting the MySQL tests into a job of their own would build everything twice and give
   Codecov two backend reports to merge.
4. **The job names stay,** `Build & test` and `E2E + frontend coverage`, so branch protection isn't affected.
5. **#655's text rules go into `requel-angular/CLAUDE.md`** here. They merged after #694 wrote that file.

## Steps

1. **`.github/workflows/ci.yml`:** remove `needs: build-and-test` from the `e2e` job. Correct the times in the
   comments, with the date they were measured.
2. **`modules/requel-app/pom.xml`:** the `forkCount` property, with a comment that says why and how to turn it off.
3. **`ReportGenerationIT.aTemplateErrorIsA422AndLeavesNoExportFileBehind`:** it compares the export files in the shared
   temp folder before and after. A report in the other JVM can add one for a moment. Wait for new files to go away
   instead, for up to 5 seconds.
4. **`ProjectXmlRoundTripIT` and `ProjectXmlStreamingRoundTripIT`:** both write `target/project-roundtrip-export.xml`,
   which nothing reads. Give each its own file name.
5. **`modules/CLAUDE.md`:** the tests share a database per JVM, and which classes share one changes from run to run.
6. **`requel-angular/CLAUDE.md`:** text sizes and weights come from the classes in `styles.scss`, and a component
   doesn't copy a shared class. Name the two tests that check it.
7. **`doc/guides/COVERAGE.md`:** two JVMs write one coverage file.
8. **`23-release-plan.md`:** #695's row says what it does now.

## Test plan

- `requel-app`'s tests in two JVMs, three times in a row, all green. Which class runs in which JVM can differ each
  time. Done: three green runs of 2,254 tests, each in a different order.
- The developer's `mvn clean verify`, which also runs the MySQL tests, with the time before and after. They can't run
  in Claude's workspace.
- `ReportGenerationIT`, the changed test: it fails when the app leaves its file behind, and passes while something else
  keeps making such files in the folder. The old version fails then.
- The PR's own CI run is the test of the workflow. Its times go in the PR. It changes a `pom.xml`, so Maven's cache
  isn't used, and both jobs download everything in that run.

## Risks

- **A test that depends on which tests ran before it.** With one JVM the order hardly changes. With two it does, so a
  failure that comes and goes after this change is most likely that. Fix the test: `modules/CLAUDE.md` already says
  not to rely on the order.
- **Mixed output.** Two JVMs write to one log. To read a failure, use the class's own file in the `test-reports`
  download.
- **Memory.** Two JVMs, each with its own MySQL, on a runner with 16 GB. If a run dies without a failing test, look
  there first.
- **Playwright runs even when the backend doesn't compile.** Runner time is free for a public repository.
- **Codecov can get the frontend report first.** By default it waits for CI to finish before it posts its checks, and
  `codecov.yml` doesn't change that. Confirm it on the PR.

## Acceptance criteria

| Criterion | How it is met |
|---|---|
| The two jobs start together | Step 1, seen on the PR's run |
| Every test still runs once | The counts above, and Codecov's count before and after |
| Backend coverage on Codecov is within half a point of the run before | The PR |
| A failing test fails the run, and its report can be downloaded | The failure steps in `ci.yml` aren't changed |
| A PR can still be merged under the current branch protection | Decision 4 |
| The PR shows the run time before and after | The PR |

## Out of scope

- Splitting Playwright, or giving it more than one worker.
- Sharing one MySQL between the 37 test classes, each with its own database in it. That is the next thing to try if the
  backend is still too slow.
- The CI run on `release/2.3` after each merge. It keeps Codecov's figure for the branch up to date.
