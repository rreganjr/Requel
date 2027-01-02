# #720 Domains: what a domain file says is what a project gets: plan

- **Issue:** https://github.com/rreganjr/Requel/issues/720
- **Branch:** `720-domain-copier-links`, from `release/2.4` at 549ae62d
- **Epic:** #719. #723, #724 and #725 build on this ticket.

## Summary

A project that uses a domain misses two things the domain's file says:

1. **Links back to what was there first.** A goal, an actor or a story that an answer adds is not
   linked to the stakeholder, actor, story or use case that lists it, when that owner came into the
   project earlier. The other order works.
2. **A use case's other scenarios.** Only its main scenario is copied.

Both are in `DomainBundleCopier`. The file format can already say both, so `domain.xsd` doesn't change.

## What the code did (the review)

Read at 549ae62d.

- `DomainBundleCopier.Copy.links()` goes through the entities copied in this run. For each one that
  holds goals, actors or stories it links those the project has. Nothing goes the other way, from a
  copied item to an owner that was not copied in this run. Goal relations do go both ways (#518).
- `DomainBundleCopier.Copy.useCase()` reads `getScenario()` and never `getAdditionalScenarios()`.
- When the project's use case already has another main scenario, the domain's main scenario is copied
  into the project and linked to no use case.
- An update to a later version copies the base set again, not the answers. `DomainApplierImpl` has two
  passes over the whole domain for that reason (#581 differing steps, #611 actor kinds), and none for
  links.
- A story's scenarios (#578) have the same fault as the goals: one that arrives after the story is not
  linked to it.
- `DomainFileChecker` reads a use case's scenarios only for the named-actor check. One that the file
  doesn't have gets only the schema's message, at the end of the file. One that is a goal or a step
  passes.
- `DomainDocument` (the domain editor's model) keeps a use case's other scenarios already: it reads
  and writes the list as the main one and then the others. No test covers it.
- `DomainLoaderImpl` and `DomainExporter` keep them too.
- `DomainEntityDto`, what `getDomain` returns, has no scenarios for a use case.

## Both faults seen failing

`DomainLinksIT` was written first and run against the code as it was: 9 cases, none passed.

- **Links back.** With the owners there first, the goal, actor, story and scenario that an answer added
  were missing from the stakeholder, the actor, the story and the use case. The two cases for a later
  version linked nothing new.
- **Other scenarios.** No use case got any of the domain's other scenarios. That is all that failed when
  the items were there first, so that order of the links did work.
- One of the nine, answering twice, stopped on a mistake in the test (a wrong column name), not on the
  fault. It was corrected before the fix was run, and never seen failing for the fault itself.

A tenth case, a story the person may not edit, was written after the fix. The review ran all ten on the old
code, on H2 and on MySQL 8.4: every one failed.

## After the review

The review (`720-domain-copier-links-review.md`) found that the first version of this change could refuse
an update that worked before, and seven smaller things. Its second look, at the fixes, found two more small
ones. What changed because of them:

- **A goal relation the project has in its own way** no longer refuses an update or an answer. Any relation
  from the one goal to the other counts as the domain's, and for a symmetric type so does the same type the
  other way round: the rule `EditGoalRelation` checks. This also fixes an old fault, where the same thing
  between two goals of the base set refused the update.
- **A link that was taken out** no longer comes back with an answer that has nothing to do with it. A run
  makes the links of what the bundle names and of what it created, not of an item that only came along. That
  goes for both ends: the actor that a use case brings isn't put back on a story, and doesn't get back its
  own goals. The second half was an old fault (traced, not run on the old code). What it gives up: an actor
  that a person made by hand, after the domain's goals arrived, no longer gets those goals when a use case
  brings it along. It gets them when the answer that adds the actor is chosen, or with the next version.
- **A goal that the file relates to itself** no longer refuses an update or an answer. That relation is
  skipped.
- **The guide** says what comes back, what is left out without a word, and what a renamed item does.

Twelve cases were added for this. Two, for the goal related to itself, failed before the second look's fix.
Of the other ten, seven failed on the first version of the change: six with the relation's
refusal, for each of its three cases in the base set and in an answer, and one with both links back.

## Scope

### The copy

- **Links both ways.** After a copy, a goal, actor or story is linked to each actor, story, use case
  and stakeholder that lists it in the domain, when the project has both and at least one of the two
  arrived with this run: the bundle names it, or the run created it. Both are matched by name, as now. A
  link the project has is not made again.
- **A story's scenarios, both ways.** The same rule (see "Decided without Ron", 4).
- **A use case's scenarios.** Each of the domain use case's scenarios, the main one first and then the
  others by id (the order of the file's scenarios), is copied as a main scenario is, and added to the
  use case when it has it neither as its main scenario nor as another one. That holds for a new use case
  and for one the project has. None is removed, replaced or made the main one.
- **Other steps.** A scenario the project has with other steps keeps them, and gets #581's issue. The
  copier already reports that for any scenario it copies, so copying the others through the same method
  is enough.

### A later version

`DomainApplierImpl.add` with an earlier version on the project copies the base set, which links what it
copies as above. Then one more pass over the whole domain links what the project has: the goals, actors
and stories of every owner, the goal relations, the stories' scenarios and the use cases' scenarios. It
creates nothing and makes no scenario the main one. This covers a link between two items that came from
answers, and it repairs a project that got a domain before this fix.

### The checker

`DomainFileChecker` refuses a use case whose `scenarioRef` or `additionalScenarios` names an id that no
scenario in the file has, at the ref, once. It also refuses one that names something else.

### `getDomain`

`DomainEntityDto` gets `scenarios`: a use case's scenarios by name, its main one first, then the others
by name. Empty for the other types. The draft's preview fills it in the same way.

### The editor

No change to its code: it kept the other scenarios already. Tests now cover it.

### Docs

`doc/guides/DOMAINS.md`: the use case's row, the story's row if its text needs it, "Checking a file",
"Answering a question", "Adding a domain to a project".

## Contracts

- `DomainBundleCopier.linkExisting(Project, Domain, User)`: the pass for a later version.
- `DomainDto.DomainEntityDto`: a tenth component, `List<String> scenarios`, never null. The
  constructors without it stay, so no caller has to change. A server from before this sends none, which
  reads as an empty list.
- Checker messages:
  - `the use case 'ID' lists the scenario 'ID', which no scenario in the file has`
  - `the use case 'ID' lists the <type> 'ID' as a scenario`

No change to a command, an endpoint, the schema, the database or a permission.

## Steps

1. This plan.
2. Failing tests for both faults, run and seen failing.
3. The copier: links both ways, the use case's scenarios.
4. The applier: the pass for a later version.
5. The checker, `getDomain`, the draft's preview.
6. The MySQL form of the new tests, the editor's publish test.
7. The guide.
8. The gates.

## Test plan

| Test | Covers |
|---|---|
| `DomainLinksIT` (new, `requel-app`, 22 cases) | The copy: both orders, all four owners, answering twice, links and goal relations that somebody changed, a use case's scenarios, a use case the project has, a scenario with other steps, two scenarios that share a step, a later version, who may edit what |
| `DomainLinksMySqlIT` (new) | The same on MySQL 8.4 with the Flyway schema: the join tables have foreign keys and primary keys there |
| `DomainLoaderIT` (+ its MySQL form) | `getDomain` shows a use case's scenarios; a domain with other scenarios is replaced by its next version |
| `DomainDraftIT` (+ its MySQL form) | Publishing a draft keeps the other scenarios, and the preview shows what the published domain shows |
| `DomainFileCheckerTest`, `DomainDocumentTest` | The checker's messages; the editor's model keeps the other scenarios |
| `WebApplicationDomainIT` (unchanged) | The Web Application domain loads as before |

## Out of scope

- `domain.xsd` and `project.xsd`.
- A relationship's use cases that arrive later. The guide says they are left out.
- A document import's other scenarios (#713).
- Showing a use case's scenarios on the app's domain page or in `requel domain show`'s text.
- Saying in the result of `AddDomain` or `ResolveIssue` how many links were made, or were left out for want
  of a permission. The guide says that they can be. (The review's finding 4.)
- The text of the app's update dialog (see "Decided without Ron", 6).
- A rule in `DomainFileChecker` that refuses a goal related to itself. The copy skips such a relation now,
  but the writer of the file isn't told. (The review's finding 10.)

## Risks

- **More is copied than before.** A project that answers a question now gets the other scenarios too,
  which is the point. A project that has a plain step with the name of one of them is refused, as it is
  for the main scenario today: steps and scenarios share one table and one unique name.
- **A project that has the domain's version already isn't repaired** by the upgrade. Adding the same
  version changes nothing, as before. Choosing the answer again, or the domain's next version, makes the
  missing links.
- **#705 merges first** (Spring Boot 4.2). The change uses only APIs the copier already uses, the new
  tests don't use Jackson, and no pom changes.

## Acceptance criteria

Tests without a class name are in `DomainLinksIT`, and run on MySQL too, as `DomainLinksMySqlIT`.

| # | Criterion | How | Test | Mark |
|---|---|---|---|---|
| 1 | A goal added by an answer is on each stakeholder and actor that lists it in the domain and is in the project | `Copy.links` goes through the domain's owners, not only through what this run copied | `whatAnAnswerAddsIsLinkedToTheOwnersThatWereThereFirst` | Verified |
| 2 | It works in either order: the owner first, or the goal first | A link is made when either end arrived with this run | `twoAnswersGiveTheSameLinksInEitherOrder`, `theOwnersThatAnAnswerAddsAreLinkedToWhatWasThereFirst` | Verified |
| 3 | Answering the same question again adds no second link | A link the project has is skipped | `answeringAgainAddsNoSecondLink` counts the join tables' rows | Verified |
| 4 | A use case with a main scenario and two others arrives in a project with all three, and the steps of the other two read with the use case's primary actor | `Copy.useCase` copies every scenario, and `Copy.links` adds the others | `aUseCaseArrivesWithItsOtherScenariosAndTheirStepsNameItsPrimaryActor` | Verified |
| 5 | A use case that was in the project gains the scenarios it lacked and loses none | The same. It only adds | `aUseCaseTheProjectHasGainsTheScenariosItLacksAndLosesNone`, with #581's issue for other steps | Verified |
| 6 | Publishing a draft from the editor keeps the other scenarios | It did already | `DomainDraftIT.publishingAnEditedUseCaseKeepsItsOtherScenarios` (and on MySQL), `DomainDocumentTest` | Verified |
| 7 | A test covers a stakeholder, an actor, a story and a use case | The fixture has one of each, in both orders | The tests of 1 and 2 | Verified |
| 8 | Web Application loads as before | The domain file isn't changed | `WebApplicationDomainIT`, unchanged, 13 cases | Verified |

`mvn clean verify` passed before the review: 3,791 tests, no failures, 30 skipped, all in old JAXB and NLP
tests that were disabled before this ticket. After the review's fixes the domain tests were run with
their MySQL forms and the MCP and gateway reads, 321 tests, and then all 145 of the command line. After the
second look's fix, `DomainLinksIT` and `DomainLinksMySqlIT` were run again, 22 cases each. No failures, none
skipped. The full run is repeated once #705 is merged in. The Angular gates and Playwright
weren't run: nothing under `requel-angular/` changed.

## Decided without Ron

1. **Does a later version bring new items of the answers a project chose?** No, as today: it copies the
   base set, and links what the project has. That includes a use case's new other scenario when an
   answer adds both: it arrives when the answer is chosen again. The guide already says that answers
   aren't copied again. If it should: copy each chosen option's bundle on an update,
   which needs a record of the chosen options and `Edit` on their types.
2. **On an update, who needs which permission for the links?** Nobody needs more than before. The
   links pass can touch kinds of items that the base set doesn't have, and the guide says an update
   needs `Edit` only on the kinds the base set adds. A link of a kind the person may not edit is left
   out. The same goes for a story that an answer's scenario belongs to. If it should be refused instead:
   drop the permission check in `DomainBundleCopier.Copy.wanted`, and the nested command refuses the whole
   update or answer. Nobody is told what was left out, apart from the guide's sentence.
3. **What becomes of the domain's main scenario when the project's use case has another main one?** It
   is added as one of the use case's other scenarios. Before, it was copied and belonged to nothing. If
   it should stay out: skip the main scenario in the use case's part of `Copy.links`.
4. **A story's scenarios** (#578) had the same fault, and the issue doesn't name them. They are in this
   ticket, since the guide's new rule would be wrong without them. If not: look for a story's scenarios
   only when the story itself was copied, in `Copy.links`.
5. **How does `getDomain` show them?** One list of names, the main one first, as the domain editor's
   content has it. The app's page and the CLI's text don't show it. If the main one should be marked:
   a second field.
6. **Does an update bring back a link that someone took out?** Yes, when the later version still has it.
   Adding a later version did that before for the base set, and now does it for the answers' items too.
   The issue asks for a later version to link what the project has, and nothing records that a link was
   taken out. The guide says so now. The app's update dialog says "What you wrote stays as it is"
   (`domain-update-dialog.ts`), which a person may read as a promise about links too: Ron may want that
   sentence changed, in a ticket on the app. If the links shouldn't come back: limit `linkExisting` to
   links with an end in the base set, which drops the repair of projects made before this fix.
7. **A use case with other scenarios and no main one** is allowed, as before, and a project gets it with an
   empty main scenario of its own name. The domain editor's list has no way to say "no main scenario", so
   publishing it there makes the first of the others the main one. Left as it is: no domain file here does
   this. If it should be refused: one more rule in `DomainFileChecker`.
