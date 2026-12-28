# #694 Split CLAUDE.md by area and keep the Claude skills in git

https://github.com/rreganjr/Requel/issues/694

Branch `694-split-claude-md` from `release/2.3`, PR to `release/2.3`. Size 3. Docs, scripts and one
CI setting. No Java, no Angular, no migration. Before #695 and #653.

## Summary

Every chat loads all 391 lines of `CLAUDE.md`. After this it loads about 180, plus the rules for the part of
the code it touches. The ticket also fixes the rules that contradict each other or are out of date,
puts the skills in git, and adds two: `requel-review` and `requel-release`.

## Decided in the issue

1. Five files: the root, `modules/`, `requel-angular/`, `requel-angular/e2e/`, and
   `doc/guides/DEVELOPMENT_WORKFLOW.md` for the ticket steps.
2. Reviews stay in `doc/work/<release>/`. A new one names its commit and gives each finding an outcome.
3. A ticket gets a review file when it is big, or touches permissions, deletes, migrations, or import
   and export.
4. `doc/guides/agents.md` and `doc/claude/skills/` are deleted.

## Decided in this plan

5. **Claude doesn't run a git or GitHub command that changes state unless told to.** Today's file says
   both "unless told" and "even when told". Being told covers that one action. "Let's commit" still
   means hand over the commands. "You commit it" means run it. Creating the branch never needs asking.
   (Changed at review, December 27.)
6. **`git status` is allowed,** always with `--no-optional-locks`, which stops it taking the lock.
7. **Nested `CLAUDE.md` files, not `@import` or `.claude/rules/`.** Imports load at the start, so they
   save nothing. Nested files also show up next to the code they describe.
8. **The root file starts with a table of what to read for what.** A chat that reaches the repo through
   a shell gets only the root file, so it has to be sent to the others.
9. **Only `.claude/skills/` is tracked.** Settings stay private.
10. **The skills don't copy rules.** `requel-review` reads the `CLAUDE.md` files and the plan.
    `requel-release` reads `RELEASE_PROCESS.md`. A step that changes is then changed in one place.
11. **The Flyway rule stays in the root file,** although it is about the backend. A documentation pass
    broke it (#304), and that chat would never have opened `modules/CLAUDE.md`.

## Where each part of the old file goes

| Old section | New home |
|---|---|
| Project Overview | Root |
| Process Instructions | Root: "Git and GitHub", "Commit message", "Work documents" |
| Development Workflow, the twelve steps | Root as eight short lines, full text in `DEVELOPMENT_WORKFLOW.md` |
| Verify gates | Root, as a table by what changed |
| Retro points, hotfixes, recovery, git locks | `DEVELOPMENT_WORKFLOW.md`, word for word |
| Parallel work | Root in three lines, full text in `DEVELOPMENT_WORKFLOW.md` |
| Build Commands, Running Locally | Root |
| Architecture, Key Patterns, CQRS, Database | `modules/CLAUDE.md` |
| Development Guardrails | `modules/CLAUDE.md`. The Flyway rule stays in the root |
| Key Documentation | Each file links the guides for its area |
| Testing, Writing tests | `modules/CLAUDE.md`. "A green Playwright run proves little" goes to `e2e/CLAUDE.md` |

**Dropped, and why:**

| Dropped | Why |
|---|---|
| "18 modules" | It is 27. The module table replaces it |
| "~37 command types", "~28" reads | About 123 and 126 |
| "59 test classes", "fully migrated from JUnit 4" | More than 400 |
| "28 authorization scenarios" | `AuthorizationIT` has 82 tests |
| `assistant-anthropic`, `assistant-openai` | No such modules. The providers are settings of `assistant-ai` |
| The "Command reference" block | The same commands as steps 1 to 12 above it |
| Links to the 2.0, 2.2 and 2.3 release plans | The root links the plan of the current release by its folder. The other two are history |
| Link to `UI_REFACTOR_PLAN.md`, section 3.1, for the API | A 2.0 plan, and out of date. The code and `AUTH_ARCH.md` are current |
| How the command factories register | Replaced: each domain has a registrar in `service-impl` |
| The Docker Hub note | `RELEASE_PROCESS.md` has it |
| Why an IDE shows the NLP data jar as missing | `NLP_DATA.md` has it |
| `mvn test` for all tests | The gate is `mvn clean verify`, which also runs the integration tests |
| `failIfNoTests=false`, `ProjectUserCreationIT`, the wording of the setup's warnings, sample branch names | Details nobody needs before starting |

## New rules

From the issue: secrets, silencing a check, saying what was verified, docs in the same change, one home
per rule. This plan adds four more:

- Check Optimus UI's installed types before using it from memory. Look for a shared component first.
- Pages use a service in `core/`, not `HttpClient`. `project-workspace.ts` and `open-issues.ts` don't,
  and are listed as known exceptions.
- If a mockup shows one screen width, ask about the others before building.
- Lint, and the typecheck of the Playwright files, are part of the gates. Both pass today.

## The two skills

**`requel-review`** reviews a branch, a PR or a merged ticket.

1. Compare against the branch it merges into: `release/<x.y>`, or `master` for a hotfix.
2. Read the plan and the `CLAUDE.md` files for what changed. Go through the acceptance criteria one by
   one.
3. Check both sides of every contract that changed:
   - a command's name in the registrar, the Angular service, the gateway, the MCP tools and the CLI
   - a DTO and its Angular model
   - a live update and the pages that listen for it
   - the XML, `project.xsd` and a round-trip test
4. Check the rules that break most: a permission on every new command and read, MySQL tests for
   deletes, the migration number, docs in the same change.
5. Prove each serious finding by running or reading it. Drop what can't be shown.
6. Write the review file when decision 3 asks for one. Otherwise give one line for the PR.
   A security hole that isn't fixed yet goes in `tmp/`, never in the public repo.

It reports, and changes no code unless asked.

**`requel-release`** runs a release candidate, a final release or a hotfix.

1. Check first, and stop at the first failure: nothing open on the milestone except what the release
   plan allows, `master` merged in, CI green on the commit, and the version, tags and Docker image as
   expected. Tags come from the remote, not from a doc.
2. Go through `RELEASE_PROCESS.md` step by step. Hand over each command and check its result before the
   next.
3. For a candidate, list every ticket in the milestone with what to try in the published image, and
   keep the results in `doc/work/<release>/`.

## Steps

1. **The five files,** from the draft reviewed on December 27. Name the sections of the UI guides by
   heading, not number, because #655 is changing them.
2. **Skills:**
   - `.gitignore`: `.claude/` becomes `.claude/*` and `!.claude/skills/`.
   - Move `issue-retro` to `.claude/skills/`, and update what it says about the default release.
   - Write the two new ones. Delete `doc/claude/`.
3. **`scripts/retro-lib.sh`:** the default release comes from the root `pom.xml`, with the same line as
   `gen-doc-index.sh`. Correct the comments that say 2.0 in `set-points.sh`, `setup-project.sh` and
   `add-milestone-issues-to-project.sh`. An explicit release still wins.
4. **`ci.yml`:** add `**/CLAUDE.md` and `.claude/**` to both skip lists. Correct the comment that names
   "Writing tests".
5. **`RELEASE_PROCESS.md`:** the two references that move, "Commits that skip the PR", and the `ci.yml`
   row in "What CI does".
6. **`scripts/check-doc-links.sh`:** find every `CLAUDE.md` in git instead of a fixed list. Correct the
   comment in `gen-doc-index.sh`, and the list in `doc/README.md`.
7. **`23-release-plan.md`:** rows for #694 and #695, the new part of #653, and the totals.

Three Java tests mention `CLAUDE.md` in a comment. The rules they mean are in `modules/CLAUDE.md`, so
they stay as they are.

## Added while building

Two reviewers who hadn't seen the work checked it: one read this ticket's diff, and one used
`requel-review` on #688. What they found and what changed:

- **`requel-release` didn't compare the version in the pom with the tag,** and the workflows don't either:
  they publish what the pom says under the tag's name. It is a check now. `RELEASE_PROCESS.md` has the
  version commit and the tag as two blocks, with that check between them.
- **`requel-review` saw an empty diff before the commit,** which is when a ticket is reviewed. It covers
  uncommitted work and new files now. It also says how to prove that a test fails without the change, and
  what to do with an old bug or a ticket that has merged.
- **`retro-lib.sh` failed when sourced from zsh,** as `issue-retro` tells you to. It works in both shells.
- **Two scripts relied on 2.0 being the default.** `set-lookandfeel-points.sh` names 2.0 itself now, and
  `restore-points.sh` takes the release from the backup's file name.
- **A skill's description was cut off at " #N",** because YAML reads that as a comment. All three are
  written as text blocks now, so the "do not use for" part of `issue-retro` is read too.
- **Rules that were wrong, some of them in the old file too:** commands that aren't an
  `AuthorizableCommand` run unchecked, a hotfix migration takes a dotted number, Playwright records no trace
  without a retry unless asked, MySQL tests are skipped without Docker, and the JDK has to be in
  `toolchains.xml`.
- **One new rule, from #688:** in an import, link an item only once it is in its project.

## Test plan

- `./scripts/check-doc-links.sh` passes, and fails when I break a link in a nested `CLAUDE.md`.
- A script lists every command, path and issue number in the old file that is in none of the new ones.
  Each one is explained in "Dropped".
- `retro-lib.sh` gives 2.3 on `release/2.3`, and an explicit `2.1.1` still gives board 2.1. No write to
  GitHub is needed for this.
- `ci.yml` still parses. The skip patterns are checked against a list of paths that must and must not
  start CI. The real proof is the first docs-only push after the merge.
- `git status` in a fresh clone shows the skills as tracked and `settings.local.json` as ignored.
- `requel-review` runs on #688, which changed the import, so it is a ticket that would get a file. The
  result goes in the PR.
- `requel-release` does its checks for `2.3.0-rc1` and must stop, because the milestone is still open.

No Maven, Angular or Playwright run is needed. CI runs once in full, because `ci.yml` changes.

## Risks

- **#655 is being built now.** Both tickets change `23-release-plan.md`, and only that. The second to
  merge fixes the totals. #655 also adds text rules and two tests, which belong in
  `requel-angular/CLAUDE.md` afterwards.
- **`issue-retro` is already in your checkout,** untracked, so a patch that adds it would be refused.
  The hand-over commands deal with that.
- **On an older branch the skills disappear,** because git removes tracked files when you switch. They
  come back with the branch.
- **A rule gets missed because its file wasn't opened.** The table in the root is the guard. If it
  happens, the rule moves to the root.

## Out of scope

- The Playwright changes (#653) and the CI jobs (#695).
- `doc/ui`, which #655 corrects.
- A script that tries out a release candidate by itself.
- Editing old plans or reviews.

## AC mapping

| Acceptance criterion | Covered by |
|---|---|
| Every old rule is in one new file, or listed as dropped | "Where each part goes", the comparison script |
| Root under 200 lines, no release number, no counts | Step 1 |
| Root says what to read for each part | Decision 8 |
| `check-doc-links.sh` passes and covers the new files | Step 6 |
| `set-points.sh <n> 0` uses the Requel 2.3 board | Step 3 |
| A nested `CLAUDE.md` or a skill doesn't start CI | Step 4 |
| `issue-retro` has one copy in git | Step 2 |
| `requel-review` has been run on a merged 2.3 ticket | Test plan, #688 |
| No existing review or plan is edited | Only `23-release-plan.md`, which is kept up to date during the release |
