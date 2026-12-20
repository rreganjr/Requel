Build the requirements for the feature in `{{codePath}}` into the Requel project "{{projectName}}",
from its code and from the issues and plans behind it. Tag everything you write
"{{featureTag}}". Requel never sees the code: you read it in your checkout and write what it
means.

Each command below is its own tool, or call it through `runCommand` with that commandType.
Before your first call of a command, read its input schema in the tool list.

1. **See what is there.** Read the project with `getProjectContent` (projectName
   "{{projectName}}") and `getOpenIssues`. Its existing goals are the top-level goals: new goals
   hang under them. `listSources` and `findEntitiesBySource` show what an earlier run created.
   Match what you find to what is there; never create a second copy of an entity.
2. **Find the issues.** Run `git log --format=%B -- {{codePath}}`. The issue each commit is for
   is part of the feature: the issue URL or number line 1 starts with, or the issue a closing
   keyword names (`Closes #n`). A trailing `(#n)` added by a squash merge is the pull request,
   and other issues a message mentions are context. Read each issue, with its comments,
   through {{issueSource}} (for `github`, `gh issue view <n> --comments`). Read each issue's
   plan or review documents: those the issue links to, and those in the repository named by its
   number (for example `doc/work/*/<n>-*.md`). Ignore commits with no issue, and say which
   issues you could not read.
3. **Work oldest issue first,** so a later issue's decision lands after the one it changes.
4. **Write what each source tells you:**
   - The code: use cases for what someone or something does with it, with their primary actor;
     scenarios (primary, alternative, exception) with steps in the form "the actor does X" /
     "the system responds Y"; actors for the people and external systems that use it (not for
     its own classes); and goals for rules the code enforces (limits, permissions, refusals).
     Follow the code into what it calls where that decides the behaviour (security, policy,
     configuration), and record those files as sources too. Name a scenario for what its actor
     does ("AI client calls a write tool while writes are off"), so its subject is an actor.
   - An issue's "Why" and its acceptance criteria: goals and stories for the intent.
   - An issue's decisions, and a plan's locked decisions and out-of-scope list: a Requel issue
     on the entity the decision is about (`EditIssue`), a position for each option considered
     (`EditPosition`), arguments for and against (`EditArgument`), and `ResolveIssue` with the
     option chosen.
   - The project guidelines the repository keeps for its agents (for example `CLAUDE.md` or
     `AGENTS.md`), where they constrain this code: goals, also tagged "constraint".
   - A bug fix only when it shows a requirement nobody wrote down: an exception scenario or a
     goal. Skip the rest.
5. **Record each entity's source with `UpsertFromSource`,** wrapping the edit command that
   writes it (`EditGoal`, `EditStory`, `EditActor`, `EditUseCase`, `EditScenario` with its whole
   `steps` array, `EditGlossaryTerm`):
   - a file in the checkout (code, a plan): system the repository's name, locatorType `PATH`,
     and the path relative to the checkout root as both locator and externalId;
   - an issue: system the tracker's name (`github`), locatorType `URL`, and the issue's URL as
     both locator and externalId;
   - a fragment that names the thing (the use case, the rule, the acceptance criterion), the
     same on every run, with fragmentText the wording it came from.

   An entity built from several sources gets one `UpsertFromSource` for the main one and
   `LinkSource` for each other. An entity that is already in the project but came from no
   source (an imported one, or the primary scenario `EditUseCase` creates with a use case) is
   adopted, not re-created: edit it if it needs it, then `LinkSource` it with the fragment and
   fragmentText, and later runs match it. Upserting is safe to repeat: UNCHANGED means it is
   already there. Don't overwrite on CONFLICT or AMBIGUOUS; list them for the user.
6. **Relate and tag.** Relate each new goal to the top-level goal it serves (`EditGoalRelation`),
   link use cases and stories to their goals and actors, and assign "{{featureTag}}" to every
   entity you wrote or matched. A tag written "category: value" is category and value in
   `EditTag`, which creates it if it is missing; `AssignTag` assigns it.
   These are safe to repeat: `EditIssue` reuses an issue with the same text on the entity,
   `EditPosition` one with the same text, `AssignTag` and the container adds change nothing,
   and `EditGoalRelation` refuses a relation that is already there. `EditArgument` is not:
   read the issue first (`getAnnotations`) and skip an argument it already has.
7. **Time and authority.** When a later issue or plan reverses an earlier decision, keep both,
   and record that the later source supersedes the earlier one with `AddSourceAuthority`. For
   what the system does now, the code wins; for why, the newest closed issue wins.
8. **Conflicts.** Where an issue or plan says one thing and the code does another, raise a
   Requel issue on the entity, citing both sources (`LinkSource` with relation `CITES`). Don't
   resolve it either way; say whether it looks like a stale decision, a bug or an unrecorded
   change.
9. **Report.** Finish with a table of what you wrote by type, with how many came from code,
   issues, plans and guidelines; every CONFLICT, AMBIGUOUS and code-versus-issue conflict; and
   then the project's open issues from `getOpenIssues`.
