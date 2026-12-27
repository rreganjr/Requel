# Development workflow

How a ticket goes from an issue to a merged PR and a retro score. The rules that always apply (who
runs git, the commit message, the gates) are in the root `CLAUDE.md`. This guide holds the steps and
the commands. How releases, milestones and version bumps work is in
[RELEASE_PROCESS.md](RELEASE_PROCESS.md).

`<n>` is the issue number, `<pr>` the PR number, and `<x.y>` the active release: the major.minor of
the root `pom.xml` version. `<release>` in `doc/work/<release>/` is the same number. Claude fills them
in before handing over a command. When a script needs it:

```bash
RELEASE="$(sed '/<parent>/,/<\/parent>/d' pom.xml | sed -n 's:.*<version>\([0-9][0-9]*\.[0-9][0-9]*\)\..*</version>.*:\1:p' | head -1)"   # 2.1
```

`master` is the default branch and holds the latest shipped release. Planned work goes to
`release/<x.y>`.

Each release has a GitHub project with its name (**Requel 2.1** for `release/2.1`).
`./scripts/setup-project.sh <x.y>` creates or reuses it, and every issue in the release is added to
it. **Story Points** is the estimate, and **Story Points (Retro)** is the actual, filled in after the
merge.

## 1. Review the ticket

Before any code, read the issue against the current code. Its acceptance criteria may have drifted as
other tickets merged. The developer runs the pull:

```bash
gh issue view <n> --repo rreganjr/Requel --json number,title,body,labels,state > tmp/issue-<n>.json
```

Report whether it is still needed, what has changed, and what blocks it. Ask the open questions and
wait for the answers.

**One ticket is one branch and one PR.** Never split it into stacked PRs, and never land part of it.
If it is too big, say so now and propose separate tickets. Ask before filing them: each one costs a
full CI run and a review. Fold small related fixes into the current ticket.

## 2. Write the plan

`doc/work/<release>/<n>-<slug>-plan.md`: scope and decisions, contracts, steps, test plan, what is out
of scope, risks, and how each acceptance criterion is met. Wait for approval before coding, above all
on risky decisions such as moving a route.

## 3. Branch

```bash
git switch -c <n>-<slug> origin/release/<x.y>
```

Claude may create the branch. Anything else that writes refs or the index, such as `git branch -D`,
`git rebase` or `git stash`, needs the developer to say so.

## 4. Implement and verify

Keep a script at `tmp/<n>-verify.sh` that runs the gates this ticket needs, so the developer runs one
command. The gates are in the root `CLAUDE.md`, and all of them must pass before the commit.

The full Playwright suite needs the whole stack, so it runs in CI. To list the failures from a CI
run, download its Playwright report and run this next to `e2e-coverage.json`:

```bash
python3 - <<'EOF'
import json; d=json.load(open("e2e-coverage.json"))
def walk(ns):
  for n in ns:
    if n.get('status')=='failed' and '.e2e.ts' in str(n.get('location','')):
      print(n['location'], '::', n.get('title'))
    for k in ('subs','rows','children'):
      if isinstance(n.get(k),list): walk(n[k])
walk(d['rows'])
EOF
```

How to read a failure is in `requel-angular/e2e/CLAUDE.md`.

## 5. Review the diff

Someone who didn't write the code reads the finished diff: a sub-agent with fresh context, or another
model. The `requel-review` skill says what to check. It goes through the plan's acceptance criteria and
reports what is wrong, not what is fine.

### Reviews

A ticket gets a review file when it is big, or when it touches permissions, deletes, a migration, or
the import and export format. For other tickets, put the result in one line of the PR text.

The file is `doc/work/<release>/<n>-<slug>-review.md`, next to the plan. It starts with this block:

```markdown
# #<n> <title>: review

- **Reviewed:** <commit, or the working tree>, on top of `release/<x.y>` at <commit>
- **By:** <person or model>, <date>
- **Result:** ready, or not ready and why

| # | Severity | Finding | Where | Outcome |
|---|---|---|---|---|
| 1 | High | <what breaks, and when> | `<file>:<line>` | Fixed in this PR |
```

Below the table: a short section for each finding, the acceptance criteria with the test that covers
each, and what was verified, traced and not checked. With nothing to report, write "No findings" in
place of the table.

- **Every finding gets an outcome before the merge:** fixed in this PR, filed as `#<m>`, or not doing
  it and why. After the merge, the file is history and nobody edits it.
- **Commit it with the code,** before the push. A later commit with only the review still runs all of
  CI, because GitHub looks at every file in the PR.
- **Never publish an open security hole.** This repository is public. Fix it first, and keep the
  finding in `tmp/` until the fix has merged.
- **A finding that keeps coming back becomes a rule** in a `CLAUDE.md`, or a test.
- **A review of a ticket that has merged** changes nothing in it, so its outcomes are only "filed as
  `#<m>`" or "not doing it". Keep the file when it found something, and commit it as a docs-only change.

## 6. Commit and push

Claude rewrites `commit.md`, and `pr.md` when the PR text should differ, then hands over:

```bash
git add <each changed file> && git commit -F commit.md && git push -u origin <n>-<slug>
gh pr create --repo rreganjr/Requel --base release/<x.y> --head <n>-<slug> --title "<n>: <summary>" --body-file pr.md
```

The message ends with `Closes #<n>`. PRs are squash-merged.

## 7. After the merge

The developer merges when CI is green. `--admin` overrides branch protection when needed. Auto-merge
is off.

**Close the issue.** `Closes #<n>` only works on a merge into `master`, so a PR into a release branch
leaves its issue open:

```bash
gh issue close <n> --repo rreganjr/Requel --reason completed --comment "Merged to release/<x.y> via #<pr>."
```

**Sync the epic,** if the ticket is under one. This reads whether the issue is closed, so run it after
the close:

```bash
bash scripts/reorder-ui-ux-subissues.sh --sync-checks --comment
```

**Set the retro points.** The second number is the estimate. Use the issue's real one if it has one,
because `0` erases it:

```bash
./scripts/set-points.sh <n> 0
```

## Retro points

**Use the scripts; never hand-run `gh project`.** The fine-grained `GH_TOKEN` this tree exports can read ProjectsV2 but cannot write it (`item-add`/`item-edit` fail with *"Resource not accessible by personal access token"*), and `gh auth refresh` cannot add scopes to an env token. `scripts/retro-lib.sh` solves this by wrapping `gh` so that `gh project` calls — and only those — use the classic `project`-scoped PAT at `~/.config/gh-tokens/rreganjr-projects`, leaving `gh issue` and git on the ambient token.

```bash
./scripts/audit-retros.sh <x.y>               # read-only: VIOLATION / MISSING / DRIFT / OK
./scripts/set-points.sh <n> 0                 # one issue: initial 0, retro auto-computed
./scripts/set-points.sh <n> 0 <retro>         # same, overriding the computed retro
./scripts/backfill-points.sh <x.y>            # fill every closed v<x.y> issue that has no retro yet
./scripts/clear-open-retros.sh <x.y> --apply  # clear retros set on still-open issues
```

**The retro number is measured, not judged:** `retro = snap_fib(commit_days(n))`, where `commit_days` counts distinct days with a commit carrying `https://github.com/rreganjr/Requel/issues/<n>` (line 1 of every commit here). The scale is ~1 working day = 1 point, snapped to Fibonacci. Calibration: #40 = 1d → 1, #73 = 3d → 3, #69 = 4d → 5, #43 = 11d → 13, #38 = 39d → 34. Override only deliberately — a value that differs from the calc shows as **DRIFT** on every later audit, and a one-day ticket pointed at 5 is worth five of #38's days on the same board.

**Zero is a legitimate retro.** An issue closed with no commit referencing it — a duplicate, a board/config fix, or work that rode along under another issue — scores **0**, and `set-points.sh` writes that 0 rather than leaving the field blank. A blank retro means "not yet scored" and stays MISSING on every audit; a recorded 0 means "closed, cost nothing" and reads OK.

Each of these has already bitten:

- **Retro is closed-only.** `set-points.sh` *silently* drops the retro on an open issue (it still writes the initial estimate), so close the issue before you score it and check the output for a `Story Points (Retro) = ` line rather than assuming the write happened.
- **The second argument is always written.** `./scripts/set-points.sh <n> 0` sets initial Story Points to **0**. If the issue carries a real pre-work estimate, pass that number instead of `0` or you will erase it.
- **Epics never carry a retro.** `is_epic` strips it from anything labelled `Epic`; the sub-issues carry the effort.
- **Backfill fills, it does not overwrite.** `backfill-points.sh` skips any issue that already has a retro (a deliberate override is not a gap) and passes each issue's existing initial estimate back through instead of zeroing it. `--recompute` re-derives set values on purpose; estimates are preserved either way.
- **Mind the GraphQL budget (5,000 points/hour).** The scripts share their lookups: the project id, the field ids and a one-shot index of every issue's state and labels are resolved once per run and passed to child processes through the environment. Budget is billed in points, not calls: the per-issue lookups are gone, and what remains is the board read at ~200 points — `item-list` pages at 100 items and each item pulls `fieldValues(first:100)`, so it is ~100 points per page regardless of `--limit` (measured: 208 points at both 200 and 500). A generous `ITEM_LIMIT` therefore costs nothing, and `warn_if_truncated` shouts if a read ever hits it. Don't hand-roll a `gh project` loop of your own — a per-issue lookup pattern exhausted the hour's budget mid-backfill once already. `gh api graphql -f query='{ rateLimit { remaining resetAt } }'` reports what's left (that query is free, and takes the token whose budget you want to check).
- **The two scripts see different sets.** `audit-retros.sh` walks the *project board*, so an issue never added to it is invisible there; `backfill-points.sh` selects by *milestone* `v<release>`, so an issue missing its milestone is invisible to that. `set-points.sh` adds the issue to the board itself, which is how a stray one gets on.

## Hotfixes

A hotfix patches the latest shipped release on `master` (`doc/guides/RELEASE_PROCESS.md`, "Hotfixes"): the same lifecycle, but the branch is cut from `origin/master` (`git switch -c <issue#>-<slug> origin/master`), the PR is `gh pr create --repo rreganjr/Requel --base master ...`, the issue goes on the patch milestone (`v<x.y.z>`) and the parent board (`./scripts/add-milestone-issues-to-project.sh <x.y.z>`), and the issue closes by itself because `master` is the default branch. After the tag, `master` is merged forward into the active release branch with a merge commit, never a squash.

## Work committed to the release branch by mistake

- **Not yet pushed:** move the commits to a branch and rewind local `release/<x.y>`:
  `git branch <issue#>-<slug>` then `git reset --hard origin/release/<x.y>` then
  `git switch <issue#>-<slug>` and carry on from "Commit and push".
- **Already pushed to `origin/release/<x.y>`:** do **not** rewrite the shared branch. The work is
  integrated; just close the issue with a comment linking the commit
  (`gh issue close <n> --comment "Done in <sha> on release/<x.y>: ..."`).

## A stranded git lock

A git command that was cut off, or run over the desktop bridge, can leave a lock file that blocks the
next one. The developer clears it:

```bash
rm -f .git/index.lock .git/*.lock .git/refs/**/*.lock
```

## Parallel work

Several tickets are often open at once. Do independent work in parallel. This is a standing request
to use sub-agents in this repository, so don't ask each time.

**Different tickets go in different chats.** Each chat has its own copy of the repository and its own
CPU and memory, so two chats can build at once. Don't run two tickets as sub-agents of one chat: they
would share one small workspace, where a single `mvn clean verify` already takes over half an hour.
Before starting a ticket:

1. Read "Parallel work" in `doc/work/<release>/`'s release plan, if it has that section, and check on
   GitHub that everything the ticket waits for is merged. If something isn't, say so and name a
   ticket that is ready. A chat may build its next ticket on top of its own unmerged one.
2. Check the open PRs, and ask which tickets other chats are working on if it isn't clear. If one of
   them changes the same files, say which files before starting.

**Parts of one ticket go to sub-agents** when they don't edit the same files:

- **Good splits:** the backend and the Angular side, once the DTOs and endpoints are written down;
  Playwright specs and page objects; reading code for a review or a plan; and a last review of the
  finished diff against the plan's acceptance table, by a sub-agent that didn't write the code.
- **Skip it** when the ticket is small or its parts keep changing the same files.
- **The main agent** writes the shared contract first. It then gives each sub-agent the plan's path,
  the files it may edit, and the tests to run.
- **Sub-agents run only the tests for their part,** and only one of them uses Maven at a time, because
  builds share `target/`. The main agent reads the combined diff and runs the full gates once, on the
  whole change.
- **Sub-agents follow every rule in the `CLAUDE.md` files.** They don't change Git or GitHub state,
  and only the main agent writes to the developer's checkout.

**Handing over while other tickets are open:**

- Name every hand-over file for its ticket: `tmp/<n>.patch`, `tmp/<n>-files.txt`,
  `tmp/<n>-verify.sh`, `tmp/<n>-commit.md` and `tmp/<n>-pr.md`. The last two replace the root
  `commit.md` and `pr.md`, which another chat could overwrite.
- Just before handing over, bring the patch up to date with `origin/release/<x.y>` and check it with
  `git apply --check`. If a merge since the last full run changed the same files, run the gates again.
- Take the next free Flyway number at that point, not when the ticket starts. A hotfix takes a dotted one
  (`RELEASE_PROCESS.md`, "Database migrations").
