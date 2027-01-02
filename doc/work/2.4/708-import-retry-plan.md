# #708 Try an import again when it loses a race

https://github.com/rreganjr/Requel/issues/708

Branch `708-import-retry` from `release/2.4`, PR to `release/2.4`. Size 1. Backend only. No migration, no change to the
file format or to who may do what.

## Summary

- **The problem:** an import that saves at the same moment as the checks of another project is refused, and the user has to
  send the same file again.
- **The change:** the import command keeps the file's bytes in place of its stream, so the handler that already tries other
  commands again can do the same for an import.
- **Found while testing:** the same race could also end in "An unexpected error occurred", for an import of a file without
  all the bundled reports, and for a new project. Both are fixed here.

## What the review found

The issue's cause holds. Read in the code:

| Where | What it does |
|---|---|
| `JpaAssistantIdentities.ensureStakeholder` | The first time an assistant writes in a project, it adds the project to the assistant's `ProjectUserRole.activeProjects` |
| `ImportProjectStreamingCommandImpl.execute` | Does the same for every stakeholder in the file, and for the user `assistant` |
| `AbstractUserRole.version` | A `@Version` column. A change to the role's projects raises it, so the one that saves last fails |
| `RetryOnLockFailuresCommandHandler` | Makes up to three attempts, unless `CommandState.isRepeatable()` is false |
| `CommandState` | Is not repeatable when a field holds a stream. The import's `inputStream` is the only one in it |

**What the command holds after a failed first attempt:**

| State | Left over from the first attempt? |
|---|---|
| The unit of work, the annotation links, the assemblers, the drafts | No. They are local to `execute()` |
| `project` | Yes: the project that was rolled back. A second run would take it for an existing project. `CommandState.restore()` puts back what was there, which for a new project is null |
| `skippedStakeholders`, `droppedStakeholderLinks`, `keptStakeholders` | Only in a restore. `CommandState.restore()` gives a collection its contents back |
| `editedBy` | Read again by `CommandState.reread()` |
| The session of the web request | Dropped by `ProjectRetryGuard.forget()` |
| The stream | Yes, read to its end. This is what the ticket changes |

**Who sets the stream:**

- `ProjectCommandRegistrar`, for `ImportProject`. The REST API, the gateway, MCP and the command line all come through it.
- `RestoreBaselineCommandImpl` and `RestoreBaselineOverProjectCommandImpl`. Their import is a nested command, and only the
  outermost command is tried again. Both make a new import command, with a new stream from the baseline's bytes, each time
  they run. So a restore is already tried again, and nothing changes for it.

**A second way to lose the race** (found by the test, after the first version of this plan):

- An import adds the bundled reports that the file hasn't got: a file from an older version, or from a project where one
  was deleted. Each is added with a command of its own, which saves what is waiting, and so meets the newer role.
- `addMissingBuiltinReportGenerators` logged that failure and went on. The transaction was already lost, so the import
  ended with an `UnexpectedRollbackException`. That isn't tried again, and the user gets "An unexpected error occurred".
- `EditProjectCommandImpl.addBuiltinReportGenerators` did the same. A new project always gets all the bundled reports, so
  there it happened every time a new project lost the race.

## Decisions

1. **`setInputStream` reads the stream at once, and the command holds a `byte[]`.** The interface stays as it is, so no
   caller changes. `CommandState` already restores a field like that, and the import never changes the bytes.
2. **Nothing changes in the retry itself:** the same three attempts, the same pauses, the same message.
3. **A lost race while adding a bundled report ends the attempt,** in an import and in a new project. Nothing changes for
   any other failure there. It is logged and the rest goes on, but what happens to the rest depends on where it failed:
   - **Inside the report's own command,** such as a name that is taken: `DefaultCommandHandler` has marked the shared
     transaction for rollback. So the rest is thrown away at the end, and the user gets "An unexpected error occurred".
   - **Before that command starts,** such as a refused permission: the rest is saved, without that report.
4. **`ProjectCommandRegistrar` closes the upload's stream.** It can now, because the command has read it.

## Memory

- **The command's peak is the same:** one copy of the file. `execute()` already read all of it into an array.
- **The bytes are held longer:** from when the command is built until the request is done, in place of only while
  `execute()` runs. An upload is at most 10 MB, unless `requel.projects.import.max-bytes` says otherwise, and the size
  is checked before the file is read.
- **An import that is refused for its permissions** is now read first. The server has already received the whole upload by
  then, and the bytes go with the request.

## Steps

1. A failing test: an import that loses its first attempt.
2. `ImportProjectStreamingCommandImpl`: the field and its setter.
3. `ImportProjectCommand.setInputStream`: say when the stream is read.
4. `addMissingBuiltinReportGenerators` and `addBuiltinReportGenerators`: let an `EntityLockException` through.
5. `ProjectCommandRegistrar`: close the stream, with a test that it is closed.

No page under `doc/` describes when a command is tried again, so there is no page to update.

## Test plan

In `CommandLockRetryIT`, which `CommandLockRetryMySqlIT` runs again on MySQL 8.4. Its `Racing` wrapper runs something at a
fixed point inside an attempt. Here that is another transaction raising the version of the assistant's role, with
`JdbcTemplate`, after the import's transaction has read the role.

| Test | What it proves |
|---|---|
| `anImportSucceedsAfterTheAssistantsRoleIsSavedMeanwhile`, for a file with the bundled reports and one without | The first attempt failed on the role's version, read from the log of the retry. There were two attempts. There is one project, with the name asked for and no " (1)". Its actors, scenarios, terms, reports, use cases, annotations and positions are those of the project the file was exported from |
| `anImportThatLosesEveryAttemptSavesNothing`, for the same two files | Three attempts, the message of today, and no project, organization or item from the file |
| `aRestoreOfABaselineSucceedsAfterTheAssistantsRoleIsSavedMeanwhile` | A restore as a new project is tried again. It passes without the change too |
| `aNewProjectIsCreatedAfterTheAssistantsRoleIsSavedMeanwhile` | Decision 3, for a new project |

With the old code, the two import tests fail for both files, and so does the new project.

In `BaselineHistoryArchiveIT`, beside the test of the size limit of a project file:

| Test | What it proves |
|---|---|
| `theStreamOfAnUploadedProjectFileIsClosed` | Decision 4, through `/api/commands/ImportProject`: for a file that is imported, and for one that can't be parsed and is answered with 400 |

## Out of scope

- **Commands that still hold a stream:** the exports, the reports and the dictionary import.
- **A lock for a new project.** A retry of an edit takes its project's lock first. An import has no project yet, so its
  second and third attempts can lose as well. Then the user gets the message, as today.
- **A file with two edited copies of one bundled report,** the second named "... (bundled)". It can't be imported, before
  this change or after it: the name for the missing report is taken (decision 3).

## Risks

- **Work outside the transaction would be done twice.** The audit entry, the change event and the start of the checks all
  come after an attempt that succeeded (read in `AuditingCommandHandler`, `CommandController` and
  `AnalysisInvokingCommandHandler`). The import itself saves only in its own transaction.

## Decided without Ron

| Question | Chosen | Why | If you choose otherwise |
|---|---|---|---|
| Read the file when it is given, or ask for it again on each attempt? | When it is given | The smallest change, and the one the issue suggests. No caller changes | `setInputStream` takes something that can open the file again, and the registrar and both restores pass that |
| Fix the lost race of a new project here, or in a ticket of its own? | Here | The same race on the same row, and the same two lines. Without them a new project gets an error that doesn't say to try again | Take the two lines out of `EditProjectCommandImpl`, and `aNewProjectIsCreatedAfterTheAssistantsRoleIsSavedMeanwhile` out of `CommandLockRetryIT` |

## Acceptance

| Criterion | How it is met | Test | Checked |
|---|---|---|---|
| An import that loses a race is tried again by itself, like other commands | Decisions 1 and 3 | `anImportSucceedsAfterTheAssistantsRoleIsSavedMeanwhile`, on H2 and on MySQL 8.4 | **Verified** |
| The second attempt reads the whole file again | Decision 1 | The same test compares the import with the project the file came from | **Verified** |
| When every attempt fails, the message stays as it is and nothing is saved | Decision 2 | `anImportThatLosesEveryAttemptSavesNothing`, on H2 and on MySQL 8.4 | **Verified** |
| A test makes the first attempt lose the race, and the import succeeds | Test plan | The first test above. It fails with the old code | **Verified** |

Also:

- **Traced:** who adds a project to the assistant's role, and who sets the stream (the tables above).
- **Verified in the review:** a restore over its own project (`RestoreBaselineOverProjectCommandImpl`) is tried again as
  before. The review ran it through the same forced race, and the content was the same as the baseline's. No test of this
  ticket covers it: the one here is for a restore as a new project.
- **Not run:** the issue's own steps, two imports of one file in the running app. The tests make the same race happen every
  time.

**Gates:** `mvn clean verify` on the finished change with #705 (Spring Boot 4) merged in, and with Docker: 3,852 tests, no
failure. 30 were skipped, all of them switched off with `@Disabled` before this change. No MySQL test was skipped. Every changed
line of main code is run by a test. `theStreamOfAnUploadedProjectFileIsClosed` fails when the registrar doesn't close the stream.

The first run on top of #705 had four failures, all in `CommandLockRetryIT`'s new test and its MySQL form. The retry worked. The
test looked for Hibernate 6's wording in the log, and it looks for the class's name now.
