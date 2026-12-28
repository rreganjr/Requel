# CLAUDE.md

Requel is a web-based requirements management system. Stakeholders model requirements as goals,
stories, actors, scenarios and use cases, discuss them in an IBIS-style annotation layer, and get
help from NLP and AI assistants. Spring Boot 3 / Java 17 backend, Angular single-page app, MySQL.

This file holds what every task needs. The rest is in the files below.

## Read these first

**Before you read or change anything under a path in this table, read its file in full.** Claude Code
loads the three `CLAUDE.md` files by itself when you open a file beside them. A chat that reaches
this repository through a shell does not, so open them yourself.

| Working on | Read |
|---|---|
| `modules/**`: Java, SQL, backend tests | `modules/CLAUDE.md` |
| `requel-angular/**`: the Angular app and its unit tests | `requel-angular/CLAUDE.md` |
| `requel-angular/e2e/**`, or a red or flaky Playwright test | `requel-angular/e2e/CLAUDE.md` |
| A ticket, from review to retro | `doc/guides/DEVELOPMENT_WORKFLOW.md` |
| What comes next in the release | The release plan and `INDEX.md` in `doc/work/<release>/` |
| A release, a hotfix, a version bump | `doc/guides/RELEASE_PROCESS.md`, with the `requel-release` skill |
| Where a document goes | `doc/README.md` |

The skills are in `.claude/skills/`. If a chat doesn't list one, read its `SKILL.md`.

Each rule is written in one place. If another file disagrees with a `CLAUDE.md`, the `CLAUDE.md`
wins, and you say so, so the other file can be fixed. Link to a rule instead of copying it.

## Git and GitHub

- **Claude doesn't run a `git` or `gh` command that changes state unless the developer tells it to:**
  no commit, push, tag, merge, PR, issue edit, comment or project edit. Creating the ticket branch
  with `git switch -c` is always fine.
- **Being told covers that one action.** "Commit this" isn't a push, and it isn't a yes for the next
  commit.
- **"Let's commit" and "let's push" mean: get it ready and hand over the commands.** Check that the
  working tree holds what it should and that the gates below passed, rewrite `commit.md` (and
  `pr.md`), then print the exact commands to paste with nothing left to fill in. "You commit it" means
  run it.
- **Name every file in `git add`.** Never `git add -A`: it would sweep in scratch files.
- **Read-only git is fine** (`log`, `show`, `diff`, `rev-parse`, `ls-files`, `status`), always with
  `--no-optional-locks`.
- **Over the desktop bridge Claude can't delete files,** so a git command that takes a lock leaves it
  behind and blocks the developer's terminal. When told to run one there, ask for delete permission
  first.
- **Every change belongs to a GitHub issue** and lands as one branch and one PR. Documentation-only,
  `scripts/**` and version-bump commits may skip the PR (`doc/guides/RELEASE_PROCESS.md`, "Commits
  that skip the PR").

### Commit message

Write it to `commit.md` at the root, replacing what is there. With several tickets open, use
`tmp/<n>-commit.md` and `tmp/<n>-pr.md`. All four are git-ignored and never staged. Rewrite them
right before the command that uses them.

```
https://github.com/rreganjr/Requel/issues/<n>

<one line: what was done, and which task of which plan>

<details by file. For a bug: what was broken, and how the fix solves it>

Closes #<n>
```

## A ticket, start to finish

The full steps and commands are in `doc/guides/DEVELOPMENT_WORKFLOW.md`.

1. **Review** the issue against the current code. Ask the open questions and wait for answers.
2. **Plan** in `doc/work/<release>/<n>-<slug>-plan.md`. Wait for approval before coding.
3. **Branch** `<n>-<slug>` from `release/<x.y>`.
4. **Implement**, with the docs in the same change (below).
5. **Verify** with the gates below.
6. **Review the diff** against the plan, with the `requel-review` skill. A big or risky ticket gets a
   review file.
7. **Hand over** the commit, push and PR commands.
8. **After the merge:** close the issue, sync the epic, set the retro points.

`<version>` is the version in the root `pom.xml` (`2.1.0-dev`), and `<release>` and `<x.y>` are its
major.minor (`2.1`). Fill them in when you hand over a command. Never write the current release number
into this file.

### Gates

Run what the change touches. Don't hand over a commit until they pass.

| Changed | Must pass |
|---|---|
| `modules/**` | `mvn clean verify` |
| `requel-angular/**`, except `e2e/` | In `requel-angular/`: `npm run lint`, `npx tsc -p tsconfig.app.json --noEmit`, `npx tsc -p tsconfig.spec.json --noEmit`, `CI=1 npm test -- --watch=false` |
| Routes, lazy loading, templates, dependencies or build settings | Also `npx ng build --configuration development` |
| `requel-angular/e2e/**` | In `requel-angular/`: `npm run lint`, `npx tsc -p tsconfig.e2e.json --noEmit`, then the specs you touched |
| Anything a user sees or clicks | The Playwright specs for it. The full suite runs in CI |

### Say what you checked

Mark each result as one of these, and never report the third as the first:

- **Verified:** you ran it and saw the result.
- **Traced:** you read the log, trace or code that shows it.
- **Assumed:** it follows from something similar, and nobody checked it.

A compile proves that code compiles, not that a rule fires. List what you didn't run.

### Update the docs in the same change

If the change alters what a user sees or does, who may do something, a state, a setting, an endpoint
or a module, update the page that describes it in the same PR: `doc/guides/`, `doc/architecture/`,
`doc/ui/` or a `CLAUDE.md`. The user guide (`website/guide/`) is different: it goes live when it
merges to a release branch, so it changes in the release's user guide ticket. When a change affects
it, give the developer the line to add to that ticket.

## Rules for all code

- **Never commit a secret:** no token, password, API key or private key in code, config, tests,
  fixtures, docs or commit messages. This repository is public. Local secrets live in `.env` and
  `~/.config/`, and CI secrets in GitHub Actions. Example files get placeholders. If you find a
  committed secret, stop and say so. Don't copy it or quietly remove it: it has to be replaced.
- **Ask before you silence a check.** That covers `eslint-disable`, `@ts-expect-error`, `@Disabled`,
  `@SuppressWarnings`, `test.skip`, `test.fixme`, a coverage exclusion and a lower threshold. If the
  developer agrees, put the reason on the same line.
- **Follow the written rule, not the nearest file.** Known debt, so don't copy it: `any` in the
  Angular unit specs, and the legacy NLP code in `nlp-jpa` and `assistant-legacy-nlp`.
- **Never edit a Flyway migration that is on a release branch or `master`, not even a comment.** The
  checksum covers every line, so any edit fails startup on every existing database (#304 did this by
  updating doc paths in comments, and #316 undid it). Bulk find-and-replace passes must skip
  `db/migration/`. A fix is a new migration.
- **Don't guess a cause.** Read the code or the log first. A wrong cause that is written down as a
  fact gets copied into the next file.

## Work documents

- Plans, reviews and rollups for a ticket go in `doc/work/<release>/`. Proposals with no issue go in
  `doc/work/backlog/`. Nothing new goes at the root of `doc/`.
- **`doc/work/` is history.** Each file was right on the day it was written, and is never edited to
  match later code. Never use one as proof of how Requel works now: check the code.
- **Reviews are kept.** When a ticket needs one, and how to write it, is in
  `doc/guides/DEVELOPMENT_WORKFLOW.md`, "Reviews".
- Use the heading `Summary`, never `TL;DR`.

## Parallel work

- **Use sub-agents for independent parts of one ticket** without asking each time.
- **Different tickets go in different chats.** Before you start one, check that what it waits for is
  merged and that no open ticket changes the same files.
- The splits, the limits and the hand-over files are in `doc/guides/DEVELOPMENT_WORKFLOW.md`,
  "Parallel work".

## Build and run

Java 17, Maven 3.6.3+, Node 22.22.3+. Set `JAVA_HOME`, and list the JDK in `~/.m2/toolchains.xml`, or
Maven stops at the first module (`doc/guides/MAVEN_TOOLCHAINS.md`). The first build downloads the NLP
data jar (`doc/guides/NLP_DATA.md`).

```bash
mvn -pl modules/requel-app -am package -DskipTests                              # app with the Angular bundle
mvn -pl modules/requel-app -am package -DskipAngularBuild=true -DskipTests=true # Java only
mvn -pl modules/requel-app -am test -Dtest=ProjectXmlRoundTripIT                # one test class
mvn -pl modules/project-jpa test                                                # one module
mvn -pl modules/requel-app -am package -Pdocker-image -DskipTests               # Docker image
```

**Always run the jar with `--spring.profiles.active=dev`,** and include it in every `java -jar`
command you hand over. It enables the reset endpoints that the Playwright setup calls, CORS for
`ng serve`, and the dev OAuth client. It also resets the login to `admin` / `admin` on the database
it points at.

```bash
java -jar modules/requel-app/target/requel-app-<version>.jar \
  --spring.profiles.active=dev --server.port=8080 \
  '--spring.datasource.url=jdbc:mysql://127.0.0.1:3306/requel?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC' \
  --spring.datasource.username=root --spring.datasource.password=password
```

The app is at http://localhost:8080/. For hot reload, also run `ng serve` in `requel-angular/` and
open http://localhost:4200/. `SPRING_PROFILES_ACTIVE=dev docker compose up` starts MySQL and the app
together, once you have built the Docker image.
