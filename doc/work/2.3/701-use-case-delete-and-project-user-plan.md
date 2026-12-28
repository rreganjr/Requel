# #701 Keep what others use when a use case is deleted, and no default project user

https://github.com/rreganjr/Requel/issues/701

Branch `701-use-case-delete` from `release/2.3`, after #653. PR to `release/2.3`. No migration. Last ticket before
`2.3.0-rc1`.

## Summary

- **Deleting a use case** no longer takes scenarios and steps that something else uses.
- **A new install has one user to sign in with, `admin`.** Only the `dev` and `test` profiles still create `project`. An
  install that has it already makes it change its first password.

Both were found while writing the user guide (#683), and both are in 2.2.

## Decisions

Each can be changed before the merge.

1. **A story keeps its acceptance scenarios.** The issue's example is about two use cases, but a story lost its scenarios
   the same way. So deleting a use case can leave a scenario that only a story uses. It is in the list of scenarios, and
   can be deleted there.
2. **A scenario nothing else uses is still deleted,** also when someone wrote it on its own and added it to the use case
   later. That is how it was, and what the permission's text says.
3. **Its own setting for the user, `requel.dev.project-user.enabled`,** off unless a profile turns it on. The setting for
   the reset endpoint, `requel.dev.reset-project.enabled`, opens an endpoint without a sign-in, which the backend tests
   have no use for.
4. **The existing startup check covers the `project` user too.** It is not deleted or locked, because an install may use
   it. The check's setting keeps its name, `requel.admin.force-password-change`.
5. **The sample project loses the user's password.** An administrator's import restores the passwords in a file, so
   importing `doc/samples/Requel.xml` would have brought `project`/`project` back. The user itself is still in the file.
   It can't sign in until an administrator gives it a password.

## What was wrong

`DeleteUseCaseCommandImpl` collected the use case's scenarios, everything in them, and deleted it all. It asked only
whether a scenario was another use case's primary scenario. `DeleteScenarioStepCommandImpl` and
`DeleteScenarioCommandImpl` then took each deleted item out of whatever else used it.

`ProjectUserInitializer` created the user at every start where it was missing. The check from #381 looked at `admin` only.

## Steps

1. **`ProjectRepository`:** `findUsingScenarioIds` (which scenarios use these steps) and
   `findScenarioIdsUsedByUseCasesOrStories`. Queries, so that what was deleted earlier in the transaction doesn't count.
2. **`DeleteUseCaseCommandImpl`:** collects the same items as before, then leaves out what is used from outside the
   collection, and what those use in turn.
3. **`StakeholderPermissionRules` and `DeleteUseCaseInput`:** the permission's text, and the command's description that
   AI clients read. The description did say that shared steps go too.
4. **`ProjectUserInitializer`,** the two profiles, and **`DefaultAdminPasswordInitializer`.** `DevProjectResetController`
   also clears the flag, for a developer's database that was once started without the `dev` profile.
5. **`doc/samples/Requel.xml`:** one line removed.
6. **`INSTALL.md`, `DOCKER_HUB.md`, `AUTH_ARCH.md`.**

## Tests

| Test | What it proves |
|---|---|
| `DeleteCascadeIT.deleteUseCaseKeepsWhatSomethingElseUses`, on H2 and on MySQL | A shared step, a shared additional scenario, a sub-scenario of another scenario, and a story's scenario with its own steps and sub-scenario all stay, in place. What only the use case used goes. The last use case takes the rest, and deleting the project leaves nothing |
| `DeleteProjectIT`, `DeleteProjectMySqlIT`, `RestoreBaselineOverProjectIT`, `RestoreBaselineOverProjectMySqlIT` | Deleting and restoring a project still remove everything |
| `ProjectUserCreationIT.theProjectUserIsCreatedOnlyWhereItIsAskedFor` | Off, it creates nothing |
| `DefaultAdminPasswordInitializerIT` | Both accounts are flagged while they have their first password |
| `ImportProjectStreamingCommandTest` | The sample carries no hash for `project`. A 1.x file that does still restores it, for an administrator only |
| `DevResetControllersTest` | The reset clears the flag |
| `LegacyUpgradeAppMySqlIT` and its subclasses | After an upgrade from 1.x, `project` can sign in and has to change its password |

Also checked on the finished change:

- `mvn clean verify` with Docker: 2,272 tests in `requel-app`, no failure, no MySQL test skipped.
- The whole Playwright suite on a new database: 370 tests, no retry, no failed call that a test didn't expect.
- The new delete test on the old code: 6 of the 8 shared scenarios and steps were gone.
- **A new install** without the `dev` profile: `project` isn't there, and `admin` still has to change its password.
  After an administrator imports the sample, nobody can sign in as `project`.
- **An existing install** with `project`/`project`, started without the `dev` profile: both users have to change their
  passwords. Started with `dev` again, the two resets clear that.
- The issue's example, in the running app: "Top up a card" keeps its step and its scenario.

## Out of scope

- **A file from 1.x that has the user with its old password.** An administrator's import restores it, as it restores every
  user in such a file. The next start flags it.
- **Deleting a scenario** also takes it out of everything that uses it. There the user chose that scenario.
- **The user guide.** Its two sentences are changed in #683, whose PR merges when 2.3.0 ships.

## Acceptance

| Criterion | Where |
|---|---|
| A step that another use case's scenario uses stays, in the same place | `DeleteCascadeIT` |
| So does another use case's scenario, another scenario's sub-scenario, and a story's scenario | `DeleteCascadeIT` |
| A kept scenario keeps its steps and sub-scenarios | `DeleteCascadeIT` |
| What nothing else uses is deleted | `DeleteCascadeIT` |
| Project delete and restore remove everything, on both databases | The four classes above |
| The permission's text is right | `StakeholderPermissionRules`, `DeleteUseCaseInput` |
| Only `dev` and the tests create `project` | `ProjectUserCreationIT`, and a start without the profile |
| An existing `project` has to change its first password | `LegacyUpgradeAppMySqlIT`, and a start on such a database |
| The sample doesn't bring the password back | `ImportProjectStreamingCommandTest`, and an import into a new install |
| The install guide says so | `INSTALL.md` |
| The Playwright suite passes | The run above |
