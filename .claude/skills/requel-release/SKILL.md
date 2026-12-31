---
name: requel-release
description: >-
  Take Requel through a release candidate, a final release or a hotfix release, following
  doc/guides/RELEASE_PROCESS.md. Checks that the release is ready and stops when it isn't, then
  hands over each command and checks its result before the next. Use for "cut 2.3.0-rc1", "are we
  ready for the release candidate", "test the candidate", "ship 2.3.0", "release the hotfix", or
  "close out the release". Do NOT use it for a normal ticket, for retro points alone (use
  issue-retro), or for repositories other than rreganjr/Requel.
---

# Run a Requel release

`doc/guides/RELEASE_PROCESS.md` holds the steps and the commands. **Read it in full first, and follow
it.** This file adds the checks around it. If the two disagree, the guide wins, and you say so.

A tag publishes at once: a GitHub Release, Docker images, and for a final version `:latest`. A version
that people have pulled can't be taken back, so the checks come before the tag.

## 1. Say what is being released

One of: a candidate (`x.y.0-rcN`), a final release (`x.y.0`), a hotfix (`x.y.z`), or closing out. Work out
the version from the remote, never from a document or from memory:

```bash
git ls-remote --tags https://github.com/rreganjr/Requel.git 'v*'
```

- The next candidate is one more than the highest `-rcN` tag of this version.
- A tag that exists is never reused, even when its release failed.

State the version, the branch and the commit in one line before going on.

## 2. Check that it is ready

Run every check and report all of them in one table: the check, what you found, pass or stop. **One stop
means no release.** Don't offer a way around it. Say what would make it pass.

**Every release:**

| Check | How | Stop when |
|---|---|---|
| Version not used | `ls-remote`, above | The tag exists |
| Branch is right | A candidate or a final: `release/<x.y>`. A hotfix: `master` | It isn't |
| CI is green | `gh run list --repo rreganjr/Requel --workflow ci.yml --branch <branch> --limit 5 --json databaseId,headSha,conclusion,status`. A push that only touched files `ci.yml` skips has no run, so take the newest commit that has one and check that nothing else changed since | No successful run covers the code being released |
| The Playwright run was clean | `gh run view <databaseId> --repo rreganjr/Requel --log`, "E2E app log": the counts of lock failures and failed commands | A count that must be 0 isn't |

**A candidate or a final release, also:**

| Check | How | Stop when |
|---|---|---|
| Scope is closed | `gh issue list --repo rreganjr/Requel --milestone v<x.y> --state open --json number,title` | Anything is open other than the Release issue. A candidate may also have what the release plan says stays open during candidates. A final release may not |
| Hotfixes are in | After a `git fetch origin`: `git log --oneline origin/release/<x.y>..origin/master` | It prints anything. Do the forward merge first. In a shallow clone it prints commits that are there, so check that `git rev-parse --is-shallow-repository` says `false` |
| Migrations are in order | `git diff --name-status v<last release> origin/release/<x.y> -- modules/requel-app/src/main/resources/db/migration` | A line doesn't start with `A`, or a number is used twice |

**A final release, also:** every finding from the last candidate is closed, and the code is what that
candidate had. If code changed since then, it needs another candidate.

**A final release or a hotfix, also:** the pages in the guide's "User-facing versions" name the new
version. The `grep` there shows what still names the old one.

**A hotfix, also:** it holds fixes only, as in the guide's "Versions" table.

When a check can't be run, for example because `gh` isn't signed in, it counts as a stop. Hand over the
command and wait for its output.

## 3. Go through the steps

Take them from the guide, in order. For each one:

1. Fill in every value, so the command can be pasted as it is.
2. Say in a few words what it changes, and whether it can be undone.
3. Hand it over. Run it only when told to: the git rules in the root `CLAUDE.md` apply here too.
4. Check the result before the next step. A pushed tag isn't a published release: wait for the workflow,
   then look at the GitHub Release and at the image.

**The version commit and the tag are two pastes.** Before handing over the tag, read the root `pom.xml` at
the commit it will point to: `git show origin/<branch>:pom.xml`. Stop if its version isn't exactly the
tag's. Nothing later catches that: the workflows publish what the pom says under the tag's name. For a
hotfix the version comes in with the last fix's PR, so it is easy to forget.

## 4. Test a candidate

The guide says how to start the published image. Test that image, never a local build.

1. List every ticket in the milestone:

   ```bash
   gh issue list --repo rreganjr/Requel --milestone v<x.y> --state closed --limit 300 --json number,title,labels
   ```

2. Write `doc/work/<x.y>/<release issue>-rc<N>-test.md` with one row for each ticket: what to try, what
   should happen, and the result. Take it from the ticket's acceptance criteria. A ticket with nothing to
   see in the app gets the test that covers it.
3. Put first what tests can't show: upgrading a copy of a database from the last release, importing a
   project exported by the last release, a sign-in on a new install, and pages that several tickets
   changed.
4. Mark each row passed, failed or not tried. **Not tried isn't passed.** Report how many of each.
5. The findings go in one ticket for the candidate. After the fixes, the next candidate repeats the
   failed rows and the first group.

## 5. Close out

Follow the guide's last steps. Then check from outside, not signed in: the release page has the jars, the
image starts, and the install guide names the new version.
