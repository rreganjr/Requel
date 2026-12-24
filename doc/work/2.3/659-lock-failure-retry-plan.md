# #659 Retry edits and deletes that lose a race with the assistants

https://github.com/rreganjr/Requel/issues/659

Branch `659-lock-failure-retry` from `release/2.3`, PR to `release/2.3`. Size 3. Backend only, no
migration.

## Summary

Renaming or deleting an item a few seconds after creating it can fail while the assistants are still
saving. #345 stopped retrying a command whose version is old, which is right. The same exception is
also used for a race with another transaction, so those stopped being retried too.

## What the review found

Measured on `release/2.3` at 69a7500d with MySQL 8.4 and the dictionary loaded: create a use case,
wait 0.3 to 3.2 seconds, read it, then delete or rename it with the version just read. **22 of 33
deletes and 5 of 33 renames failed**, in three ways:

| What happened | What the user got | In the issue |
|---|---|---|
| MySQL chose the command as the victim of a deadlock (`update usecases`) | "The Unknown Type is out of date." | Yes, as a lock failure |
| The assistant changed a shared position while the command removed the same position from the use case's issues (`AddWordToDictionaryPosition`) | "The Unknown Type is out of date." | Yes |
| The assistant saved an annotation on the primary scenario after the delete had read it, so the delete broke a foreign key (`scenarios_annotations`) | The database's own message: "Cannot delete or update a parent row..." | **No.** The fourth criterion needs it |

- **Every deadlock is affected.** `ExceptionMapper` runs inside the retry handler and turns
  deadlocks into `StaleVersionException` as well. The handler's own branches for the Hibernate and
  Spring lock exceptions are never reached in the app.
- **A plain re-run isn't safe for a create.** A command remembers what it made: a new scenario's step
  commands each hold their new step. After a rollback those rows are gone, so a second attempt would
  try to update steps that don't exist.
- **A lock wait timeout** (50 seconds on MySQL) isn't mapped at all and is reported as a 500.

## Decisions

1. **A race gets its own exception.** `EntityLockException.concurrentUpdate(...)` returns a plain
   `EntityLockException` that keeps its cause. The adapters use it. `StaleVersionException` is only
   for a version the caller sent.
2. **A race is retried, up to 3 attempts in all,** with the short random pause #495 uses (50 to 200
   ms, growing). Each attempt is a new transaction. It checks the caller's version against the
   current data, so an old version is still refused at once.
3. **A foreign key failure is retried too,** because the row in the way was saved during the command.
   If it still fails after three attempts, its own message is shown, since it may be a real defect.
4. **Each retry starts from the command as it was sent, with current entities.** The handler records
   the command's fields, and those of the commands nested in it, before the first attempt and puts
   them back before the next. Then it reads the entities they hold again. Nine commands change the
   entity they are given and merge it, and a rollback doesn't undo that in memory: a retried glossary
   rename would see the new name already there and lose its #348 synonym, and a retried delete of a
   project would find no stakeholders and refuse its owner.
5. **A command that reads or writes a stream is not retried** (project import, export, reports). The
   first attempt has already used the stream.
   Nor is one that saves in several transactions of its own (`RunsOnce`: document import and bulk
   resolve). Part of its work is already saved, and those transactions would wait for the lock in
   decision 8.
6. **A lock wait timeout is not retried,** because the user has already waited 50 seconds. It gets the
   new message in place of a 500. That includes waiting for the lock in decision 8.
7. **When the retries run out:** 409 with the code `CONFLICT` and "This item is being updated. Try
   again in a moment." The editors show that and keep what was typed. They reload only for
   `STALE_VERSION`. The gateway keeps answering `CONFLICT`.
8. **A retry takes the project's lock first** (added while building). The assistants take the same lock
   before they save (#279), so a retry waits for the run that is saving, and the next run waits for it.
   Only a retry takes it, so ordinary edits in a project still don't wait for each other. Then it
   drops what the request's session has read, and reads the command's entities once more: the
   authorization check reads the project before the lock, and that copy can be old by the time the
   lock is granted.

   Three plain attempts weren't enough, because a delete in a busy project takes a second or two:

   | Build | Runs | Commands that lost all three attempts |
   |---|---|---:|
   | Retry only | 128 use case browser tests | 15 |
   | Retry with the lock | 64 use case browser tests | 0 |
   | Retry with the lock | API sweep while other use cases are created | 13 |
   | As built: lock, session dropped, entities read again | the same sweep, 40 commands | 0, and none needed a third |
   | As built | 68 use case browser tests, 70 commands retried | 0 |

   The browser tests passed every time. The 15 were in their cleanup, which ignores a failed delete.

## Steps

1. **platform-core, exceptions:** `concurrentUpdate`; `staleEntity` without a type says "item".
   Remove `deadlock(...)`, `LockAcquisitionExceptionAdapter` and `StaleObjectStateExceptionAdapter`,
   which nothing uses. `ExceptionMapper` maps the two pessimistic-lock exceptions.
   `ConstraintViolationExceptionAdapter` keeps the database's exception for a foreign key failure.
2. **platform-core, retry:** `CommandState` (record, restore, read the entities again), and one retry
   branch in `RetryOnLockFailuresCommandHandler` in place of the six it has. The branch that handed
   one reloaded entity to the command goes, since every entity is now read again. `RetryGuard` drops
   the session, reads an entity and takes the lock; `DefaultCommandHandler` runs the lock first in the
   transaction; and `ProjectRetryGuard` in requel-app implements it with `AssistantProjectGate`.
3. **service-impl:** `InProcessCommandGateway` answers `CONFLICT` for any `EntityLockException`. The
   document import and bulk resolve commands are `RunsOnce`.

## Test plan

- **`RetryOnLockFailuresCommandHandlerTest`:** each kind of race is retried and gives up after three;
  an old version, a lock wait timeout, a stream command and a `RunsOnce` command are tried once; the
  entities are read again before the authorization check and again with the lock held.
- **`CommandStateTest`:** fields, nested commands, lists changed in place, proxied commands, and
  entities replaced.
- **`ProjectRetryGuardTest`:** which commands have a lock, and what happens when it can't be had.
- **`CommandLockRetryIT`, and the same on MySQL 8.4:** through the application's own handler chain,
  with the other transaction run at a fixed point inside the command:
  - rename and delete a use case while an annotation is saved on it, and on its primary scenario
  - create a scenario with steps, with the first attempt failing after they are made
  - rename a use case while an assistant is saving on every attempt
  - delete a use case in a web request's session, with the project saved before the lock is granted
  - rename a glossary term, edit a shared position, and delete a project as its owner, each losing its
    first attempt. All three fail when the entities aren't read again.
  - MySQL only: the project stays locked for longer than the database waits
  - an old version is refused after one attempt
- **`ExceptionMapperTest`, `CommandControllerTest`, `InProcessCommandGatewayTest`:** the code and the
  message.
- **The measurement above, again:** expect 0 failures.
- **`use-cases.e2e.ts`, repeated,** against the packaged app with the dictionary loaded.
- `mvn clean verify`.

## Out of scope

- When the assistants run (the issue rules it out).
- Services that open their own transaction around commands (baselines, document import). A nested
  command is still not retried on its own (#247).

## Risks

- **A retry repeats work that isn't in the transaction.** The audit entry, the change event and the
  assistant dispatch all happen after a successful attempt, so they happen once.
- **Restoring fields by reflection** can miss state a command keeps somewhere unusual, such as inside
  an object that is neither a command, an entity nor a collection. The tests cover the nested create
  and the commands that change the entity they are given.

## AC mapping

| Acceptance criterion | Covered by |
|---|---|
| A lock failure is retried and succeeds if the version is still current | Decisions 1 to 4, and 8; `CommandLockRetryIT` |
| An old version is refused at once with a 409 and not retried | Decision 1; `CommandLockRetryIT`, handler test |
| After the retries, the message says to try again and never "Unknown Type" | Decision 7; controller and mapper tests |
| An edit and a delete while another transaction saves an annotation on it or its primary scenario | `CommandLockRetryIT`, `CommandLockRetryMySqlIT` |
| `use-cases.e2e.ts` passes repeatedly with the dictionary loaded | Repeated run, results in the PR |
