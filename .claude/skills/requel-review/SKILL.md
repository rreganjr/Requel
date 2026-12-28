---
name: requel-review
description: >-
  Review a Requel branch, pull request or merged ticket against its plan, its acceptance criteria
  and the project's rules, and write the review file when the ticket needs one. Use for "review #N",
  "review this branch", "review my diff before I push", "check the PR for #N", or as the last step
  of a Requel ticket. Reports findings and changes no code unless asked. Do NOT use it for reviewing
  an issue before work starts (that is step 1 of doc/guides/DEVELOPMENT_WORKFLOW.md), or for
  repositories other than rreganjr/Requel.
---

# Review a Requel change

Find what is wrong with a finished change before it merges. The rules are not in this file: they are in
the `CLAUDE.md` files, and this says how to check a change against them.

Work with fresh eyes. If you wrote the code in this chat, give the review to a sub-agent that didn't.

## 1. Get the right diff

The base is the branch the change merges into: `release/<x.y>` for planned work, `master` for a hotfix.
`<x.y>` is the major.minor of the root `pom.xml`.

**Before the commit,** which is when a ticket is normally reviewed. New files aren't in a diff, so list
them and read them too:

```bash
git --no-optional-locks diff --merge-base --stat origin/release/<x.y>
git --no-optional-locks ls-files --others --exclude-standard
```

**After it:**

```bash
git --no-optional-locks diff --stat origin/release/<x.y>...HEAD     # a branch: three dots, as the PR shows it
git --no-optional-locks show --stat <commit>                        # a merged ticket: its squash commit
```

Two dots would also list what the base gained since, as if this change had removed it. **An empty diff
means you are looking in the wrong place,** not that there is nothing to find.

Then read the diff itself, without `--stat`. A long one gets cut off, so read it by module or folder:
add `-- modules/project-jpa`, for example.

## 2. Read what it was meant to do

- The plan: `doc/work/<release>/<n>-*-plan.md`.
- The issue's acceptance criteria, and the PR text if there is a PR:
  `gh issue view <n> --repo rreganjr/Requel` and `gh pr view <pr> --repo rreganjr/Requel`. If `gh` can't
  sign in, look for them in `tmp/`, or ask for them.
- The root `CLAUDE.md`, and the one for each area in the diff. The table at the top of the root file
  says which. Judge an older ticket's code by these rules, and how it was done by the rules of its time.

## 3. Check it

**The acceptance criteria, one by one.** For each: which code does it, and which test would fail
without it. "The code is there" is not enough. When you can build, prove it: put the old main code back,
keep the new tests, and see that the right ones fail. Do this in a copy, never in the developer's
checkout:

```bash
git clone -q . <scratch>/r<n> && cd <scratch>/r<n>
git checkout -q <commit>
git checkout <commit>^ -- $(git diff --name-only --diff-filter=M <commit>^ <commit> -- 'modules/*/src/main/*')
```

**Both sides of every contract that changed.** Each of these compiles when only one side changes:

| Changed | Look at |
|---|---|
| A command's name or input | Its registrar in `service-impl`, the Angular service in `core/`, `gateway-api`, `mcp-server`, `requel-cli` |
| A DTO or a read | The Angular model in `models/`, the gateway client, the MCP tools |
| A live update | What publishes it, and every page that subscribes to it |
| Project or domain XML | `doc/samples/*.xsd`, the import, the export, and a round-trip test |
| A route, a label or a test id | The page objects and specs in `requel-angular/e2e/` |

**What breaks most often here:**

- A new command or read without a permission check, or without a case in `AuthorizationIT`.
- A delete or a join table tested only on H2. It needs a MySQL test.
- An applied migration edited, or a number that another branch has taken.
- A refresh or a cascade that points from a child to its parent.
- A test that would still pass with the fix removed.
- A check silenced: `@Disabled`, `eslint-disable`, `test.skip`, a lower threshold.
- A guide that describes the old behaviour.

**What was left out.** Compare the diff with the plan's steps. Something the plan promised and the diff
doesn't have is a finding, unless the plan or the PR says why.

## 4. Prove each finding

- Open the file at that line and read around it. A diff hides the guard three lines up.
- For a serious finding, show the failure: run the test, or write a small one that fails. If you can't
  run it, trace the code path and say that you traced it.
- Run the test classes the change touches, one Maven at a time, in the copy. The full gates are the
  author's job, and CI's.
- Drop what you can't show. A guess costs the developer more time than it saves.
- Don't report style that lint covers, or code the change didn't touch.
- An old bug that you came across goes in the table marked "old", with a suggestion to file it. It
  doesn't make the change "not ready".

| Severity | Means |
|---|---|
| High | Lost data, a permission hole, a missed acceptance criterion, or a wrong result in ordinary use |
| Medium | A wrong result in a rare case, or something that will break or mislead someone: a missing test, a rule not followed |
| Low | Small, and worth fixing while the file is open |

## 5. Report

In the chat, in this order: ready or not and why, then the findings with the worst first, then what you
ran, what you only traced, and what you didn't check. Each finding says what breaks and when, where it
is, and the smallest fix.

"No findings" is a good result. Don't pad it.

## 6. Write it down

`doc/guides/DEVELOPMENT_WORKFLOW.md`, "Reviews", says which tickets get a review file and gives the
header. For the others, write one line for the PR text: what was reviewed, by whom, and the result.

- Fill in the outcome of every finding once the developer has decided: fixed in this PR, filed as `#<m>`,
  or not doing it and why. For a ticket that has already merged, see the last point of that section.
- **An open security hole never goes in the repository or on GitHub.** Both are public. Put it in
  `tmp/<n>-review-private.md`, tell the developer in the chat, and leave it out of the review file until
  the fix has merged.
- If the same finding keeps coming back in reviews, propose a rule in a `CLAUDE.md`, or better, a test.

Don't fix anything until asked. Don't commit the file: hand it over with the change it reviews.
