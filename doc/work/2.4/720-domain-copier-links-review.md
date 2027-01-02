# #720 Domains: what a domain file says is what a project gets: review

- **Reviewed:** the working tree of `720-domain-copier-links`, on top of `release/2.4` at 549ae62d
- **By:** Claude Opus 5.6, a sub-agent that didn't write the change, January 2, 2027
- **Result:** ready, after a second look at the fixes. The first look said not ready: finding 1 made an
  ordinary update fail that works on `release/2.4` today. The fixes for 1 to 8 hold, and 3 is kept on
  purpose. The second look found 9 and 10, both Low. Neither has to hold up the commit. See "Second look".

| # | Severity | Finding | Where | Outcome |
|---|---|---|---|---|
| 1 | High | Adding a later version is refused as a whole when two goals that came from answers have a relation of another type, or a symmetric one the other way round, than the domain's. It worked before. | `DomainBundleCopier.java:947`, `:1078`, called from `DomainApplierImpl.java:109` | Fixed in this PR |
| 2 | Medium | An actor that somebody took off a story comes back when any later answer adds a use case with that actor as its primary actor. It stayed off before, and nothing says so. | `DomainBundleCopier.java:979` | Fixed in this PR, for both ends of a link |
| 3 | Medium | A later version now puts back every link that somebody took off an answer's items. Before, that held for the base set only. Neither the guide, the PR text nor the app says so. | `DomainApplierImpl.java:109`, `DOMAINS.md:438` | Not doing it: the issue asks for it. The guide and the PR text say so now |
| 4 | Medium | A link left out of an update for want of a permission is reported to nobody, and adding the same version again as somebody who may make it changes nothing. | `DomainBundleCopier.java:979`, `DomainApplierImpl.java:98` | Fixed in this PR: the guide says so. Not doing the count in the result here |
| 5 | Low | A scenario renamed in the project is added to its use case a second time, under the domain's name, by the next version. Before, the use case stayed as it was. | `DomainBundleCopier.java:658`, `:933` | Fixed in this PR: the guide says so |
| 6 | Low | A use case brings another scenario that only an unchosen answer adds. If the project has a step of that name, adding the domain is now refused. Only a file that splits the two does this. | `DomainBundleCopier.java:658`, `:642` | Fixed in this PR: the guide says so |
| 7 | Low | Two sentences in the guide don't match the code. | `DOMAINS.md:379`, `:386` | Fixed in this PR |
| 8 | Old, Medium | Finding 1 for the base set: a retyped relation between two of its goals refuses the update on `release/2.4` too. | `DomainBundleCopier.java:1078` | Fixed in this PR, by the fix for 1 |
| 9 | Low | From the fix for 2: an actor that a person made by hand after the domain's goals arrived no longer gets those goals when a use case brings it along. It did before. The guide's "Matches by name" still says it does, and the plan doesn't name it. | `DomainBundleCopier.java:992`, `DOMAINS.md:359` | Fixed in this PR: the guide and the plan say so. The rule stays |
| 10 | Low | A later version whose file relates an answer's goal to itself refuses the update. It worked before. The checker lets such a file through. | `DomainBundleCopier.java:961` | Fixed in this PR: the copy skips it. Not doing the checker's rule here |

"Old code" below is `release/2.4`'s main code under this ticket's tests. Each probe was run on both. The
line numbers of 1 to 8 are those of the first look.

## 1. An update is refused over one goal relation

`linkExisting` goes through every goal relation in the domain. `hasRelation` looks for one of the same
type. When the project's two goals have a relation of another type, it says "no", and `EditGoalRelation`
refuses a second relation between the same goals. That exception ends the whole update.

| What happened in the project | Old code | This change |
|---|---|---|
| Somebody changed the type, from Refines to Supports | Updated | Refused |
| The domain's next version changed the type | Updated | Refused |
| Somebody entered Conflicts from B to A, and the domain has it from A to B | Updated | Refused |

The message is: `"Tools are safe to use" already has a Supports relation to "Tools come back on time";
change that relation's type instead.` So the only way to get the update is to give up your own edit.
In the second case every project that chose the answer is stuck. The guide says "Nothing is overwritten".

Web Application has 24 relations, and 20 of them have an end in an answer. None changed its type between
versions 1 and 4. The fixture of the new tests has no goal relation, so no test could see this.

**Smallest fix:** in `hasRelation`, any relation from the one goal to the other counts, whatever its
type, and for a symmetric type so does the same type the other way round. Tried in a copy: all three
cases update, and the project's relation stays. It needs a test for each case.

**Outcome:** fixed in this PR, as proposed. Three tests in `DomainLinksIT`, each with the two goals in the
base set and in an answer: `aLaterVersionKeepsARelationThatSomebodyRetyped`,
`aLaterVersionThatRetypesARelationLeavesTheProjectsAsItIs` and
`aLaterVersionTakesASymmetricRelationEnteredTheOtherWayRoundAsItsOwn`. All six cases failed before the fix,
with the message above. A fourth test checks that a directed relation the other way round doesn't count as
the domain's. The fixture has a goal relation now, so the tests for both orders and for answering twice
cover it as well.

## 2. A removed link comes back with an unrelated answer

`wanted` makes a link when this run "copied" the item. That includes an actor the project had already and
that only came along as a use case's primary actor. So each answer that adds a use case puts that actor
back on every story and use case that lists it.

Shown with the new tests' fixture, with the Librarian and the story in the base set: take the Librarian off
"Member borrows a drill", then choose the answer that adds "Lend a tool". The Librarian is on the story
again. With the old code it stays off. The draft Gated Content Site has this shape: Anonymous Visitor is on
all three base stories, and is the primary actor of the use case that "A teaser of every item" adds (traced,
not run). Web Application doesn't.

**Smallest fix:** link an item to an owner that was there before only if this run created the item, or the
bundle names it. Tried in a copy, together with the fix for 1: the actor stays off, and `DomainLinksIT`,
`AddDomainIT`, `DomainOptionApplyIT` and `WebApplicationDomainIT` pass.

**Outcome:** fixed in this PR. It had another half, which the old code has too (traced): the actor that only came
along also got back a goal that somebody had taken off it. So the rule holds for both ends of a link: it is
made when the bundle names one of them, or this run created it.
`anAnswerLeavesOutTheLinksOfWhatItOnlyBringsAlong` takes out one link of each kind, and both were back before
the fix. An answer chosen again still puts back the links of the items it names
(`anAnswerChosenAgainPutsBackTheLinksOfWhatItAdds`), and the guide says so.

## 3. A later version puts removed links back

| Link taken out | Old code, after the next version | This change |
|---|---|---|
| Between two items of the base set | Back | Back |
| Between items that answers added | Stays out | Back |
| Another scenario taken off its use case | The use case never got it | Back |

The author's reason holds: nothing records that a link was removed, and the pass also repairs projects
made before this fix. But it is a change a user can object to:

- The guide promised little before: the base set is copied, steps are checked, actors' kinds are filled.
  It said nothing of answers' items.
- The app's update dialog says "Adds missing starter items and links or fills gaps in matching items. What
  you wrote stays as it is." (`domain-update-dialog.ts:52`).
- The counts after the update don't include these links, so nobody sees that it happened.

**Smallest fix:** say it in `DOMAINS.md` and in the PR text: "A link you took out comes back if the later
version still has it." The plan's decision 6 has it, and only there. The dialog's text is for a ticket on
the app. Whether it should work this way is the developer's choice.

**Outcome:** not doing it, because the issue's Work list asks for a later version to link what the project
has. `DOMAINS.md` and the PR text say it now, and `aLaterVersionPutsBackALinkThatWasTakenOut` covers it. The
plan's decision 6 names the dialog's sentence as one Ron may want changed.

## 4. Left out, and nobody is told

Somebody with `Edit` on annotations and goals only updates a project. The use case gets no other scenarios
and the story no second actor. The result says `UPDATED`, with no word about it. An administrator who
then adds the same version gets `UNCHANGED`, and the links stay missing. Only the domain's next version,
or choosing each answer again, makes them.

It is no step back: the old code never made these links. Refusing the update would be worse.

**Smallest fix:** a sentence in the guide, that the links left out come with the next version or when
somebody with the permission chooses the answer again. Better: the number of links left out in the
command's result.

**Outcome:** the sentence is in the guide, in this PR. `aLaterVersionLeavesOutTheLinksThePersonMayNotMake`
also covers what it says: the same version again is `UNCHANGED` and makes no link, and the answers chosen
again by an administrator make them all. Not doing the count in the result, because it changes what the
command returns. It is under "Out of scope" in the plan.

## 5. A renamed scenario arrives twice

The base set has a use case. Somebody renames its main scenario and one other. After the next version the
use case has five scenarios: the two renamed ones, both again under the domain's names, and the third. The
old code made the same two copies but left the use case alone.

It follows from matching by name, and from the plan's decision 3. **Smallest fix:** a sentence under
"Matches by name": an item renamed in the project is no longer matched, and arrives again.

**Outcome:** the sentence is in the guide, in this PR.

## 6. A scenario that another answer adds

A use case in the base set lists a scenario that only an answer adds. The project gets the scenario with
the use case, whether or not anybody chooses that answer. And a project with a plain step of the
scenario's name is refused with the `IllegalStateException`, where `AddDomain` worked before.

How likely is it?

- **In one file:** never. The checker counts steps and scenarios as one type, so they can't share a name.
- **Use case and scenario in the same bundle,** as the guide asks: refused before as well, because the
  scenario was copied by itself. This change makes no ordinary case fail. Both codes were run.
- **In different bundles:** new, as above. Neither Web Application nor the draft domain does it.

So the plan's risk is smaller than it reads. **Smallest fix:** none in the code. One sentence in the
`<adds>` row would do: a scenario that an answer adds still comes with a use case that lists it.

**Outcome:** the sentence is in the guide's `<adds>` row, in this PR.

## 7. The guide

- "Choosing the same option again changes nothing" (line 386). It makes missing links, which the PR text
  offers as the repair, and puts removed ones back.
- "A scenario is left off a story that was there before when you have no `Edit` on stories" (line 379).
  The same goes for a use case's other scenario without `Edit` on use cases (traced).

**Outcome:** both sentences are corrected in this PR.

## 8. Finding 1 for the base set

**Outcome:** closed by the fix for 1. The base set half of the three tests covers it.

## Second look

At the fixes only, in a fresh copy, on H2.

**Finding 1 is fixed.** `hasRelation` now says "yes" in each case where `EditGoalRelation` would refuse a
second relation. A probe made 256 pairs of goals: no relation, Supports, Conflicts or Duplicates, in each
direction, in the domain and in the project. An update, a second update, the answer chosen again, and a
fresh project all went through, with the goals in the base set and in an answer. No relation of the
project was lost or retyped, and the number of new ones is what the rule gives.

- **Several relations between the same two goals.** The project can hold one in each direction. Of two in
  a file that go the same way, the loader keeps the first.
- **A symmetric type against a directed one the other way round.** Both stay, as when a person enters them.
- **The same symmetric type in both directions in one file.** The first is made. The old code refused the
  whole answer.
- **One case is left:** finding 10.

**Finding 2 is fixed, and the rule for both ends is the one to keep.** It breaks no acceptance criterion:

- A goal that an answer adds reaches every stakeholder and actor in the project that lists it. The goal
  arrived, so it doesn't matter how the owner got there.
- With the goal first, an owner that an answer names or creates is linked. So is an actor that a person
  made by hand before the goals came.

What it gives up is finding 9. The narrower rule, which keeps the old code for owners, was run too. It
gives that actor its goals, and it also puts back a goal that somebody took off an actor. Two answers of
the draft Gated Content Site bring a base set actor that has goals, so there it would happen (traced). No
domain file in the repository has the shape of finding 9 with goals on the actor.

**Findings 3 to 8.** The guide's sentences match the code, and so does the plan's decision 6.

### 9. An actor made by hand

The goals are in the base set, and the actor is in an answer that nobody chose. A person makes an actor of
that name after adding the domain. Then an answer adds a use case with it as the primary actor.

| Librarian's goals | Old code | This change | Narrower rule |
|---|---|---|---|
| After the answer that brings it along | Both | None | Both |
| After the answer that adds it, or the next version | Both | Both | Both |

So nothing is refused, and it puts itself right later. But "Matches by name" says that a matched entity
gets "the actors, goals and stories it lacks", and "Links both ways" says that one that only comes along
doesn't. **Smallest fix:** in the first sentence, "the actors, goals and stories it lacks (not for an item
that only comes along, see 3)", and the case in the plan's "After the review".

**Outcome:** fixed in this PR, as proposed. "Links both ways" also says when such an actor gets its goals.
The rule stays as it is, for both ends.

### 10. A goal related to itself

`linkExisting` reads every relation in the domain. A goal that the file relates to itself reaches
`EditGoalRelation`, which refuses it: `A goal cannot have a relation to itself.` With the goal in an answer
the old code updated the project. With the goal in the base set, adding the domain is refused on both.

It takes a mistake in the file, and no domain file in the repository has it. **Smallest fix:** skip a
relation from a goal to itself in `links`, with a test. That also covers a domain that is loaded already.
Refusing it in `DomainFileChecker` would be better for the writer, and can be a ticket of its own.

**Outcome:** fixed in this PR, as proposed. `aGoalThatTheFileRelatesToItselfGetsNoRelation` covers an update
and an answer, with the goal in the base set and in an answer. Both cases failed before the fix, with the
message above. Not doing the checker's rule here: it is under "Out of scope" in the plan.

## The questions asked

**Permissions.** No hole found.

- A new link changes an owner that the person may have no `Edit` for: a goal is added to a stakeholder, an
  actor, a story or a use case with `Edit` on goals alone. `AddGoalToGoalContainer` asks for the same when
  a person does it by hand, and the actor and story commands work the same way.
- A scenario's links ask for `Edit` on the story or the use case, and are left out without it.
- Nobody who was refused before gets through now. Apart from findings 1, 6 and 10, nobody is refused who got
  through before: links from an item in the bundle still refuse the whole answer, as they did.
- `wanted` and the command handler use the same check, on the same project and user.

**Both orders and answering twice.** Right, on H2 and MySQL. An item the project had under the name is
matched and linked. One that somebody deleted is skipped by the pass for a later version.

**The checker.** Web Application and the draft domain pass it, run with the built command line tool. The
draft domain was also loaded, added to a project, answered (the first answer of each of its six first
questions) and updated to a version 2. "Open a gated item" has its three scenarios.

- **A domain that is loaded already** isn't checked again. Before, a scenario ref to something else was
  dropped without a word on loading, so no stored domain has one (traced).
- **At startup** a bundled file that fails is logged and skipped, and the loaded version stays (traced).
- **A saved draft** is only parsed when it is opened, so it opens, with the problem listed. Publishing is
  refused until it is fixed. The editor drops refs to missing items on each save (traced).

**The reads.** `scenarios` is an added field. The Angular model doesn't have it, as it doesn't have `kind`,
`technology` and `parent` of #645, and no screen needs it. The MCP tool passes the DTO on. The command
line's text leaves it out, and an older server's answer reads as an empty list (tested).

## Acceptance criteria

Tests without a class are in `DomainLinksIT`, which also runs as `DomainLinksMySqlIT`.

| Criterion | Test | Fails with the old code |
|---|---|---|
| A goal added by an answer is on each stakeholder and actor that lists it | `whatAnAnswerAddsIsLinkedToTheOwnersThatWereThereFirst` | Yes |
| Either order | `twoAnswersGiveTheSameLinksInEitherOrder`, `theOwnersThatAnAnswerAddsAreLinkedToWhatWasThereFirst` | Yes |
| Answering again adds no second link | `answeringAgainAddsNoSecondLink` | Yes |
| A use case arrives with all three scenarios, and the steps name its primary actor | `aUseCaseArrivesWithItsOtherScenariosAndTheirStepsNameItsPrimaryActor` | Yes |
| A use case that was there gains what it lacked and loses none | `aUseCaseTheProjectHasGainsTheScenariosItLacksAndLosesNone` | Yes |
| Publishing a draft keeps the other scenarios | `DomainDraftIT.publishingAnEditedUseCaseKeepsItsOtherScenarios`, `DomainDocumentTest` | No: it worked already, as the plan says |
| A stakeholder, an actor, a story and a use case are covered | the fixture has one of each | Yes |
| Web Application loads as before | `WebApplicationDomainIT`, unchanged | Doesn't apply |

With the old main code all 10 cases of `DomainLinksIT` fail, on H2 and on MySQL 8.4. So does the tenth,
which the plan says was never run that way. The new cases in `DomainFileCheckerTest` (2) and
`DomainLoaderIT` (1) fail too.

## What was checked

- **Verified** (run in a copy): the new tests on both codes, and 14 probes on both, for findings 1 to 6
  and 8. The fixes for 1 and 2, tried together.
- **Verified** (read from the reports of the author's run, which compiled everything after the last
  change to the code): `mvn clean verify` passed with 3,791 tests, no failures and 30 skipped. None of the skipped is a
  domain test, and the MySQL forms ran in full.
- **Verified** (second look, in a fresh copy, H2): 12 domain test classes with the fixes, 191 tests, no
  failures, none skipped, `DomainLinksIT` with its 20 cases among them. 10 new probes on the old code, the
  fixed code and the narrower rule. Four of the classes were run with the narrower rule, and only
  `anAnswerLeavesOutTheLinksOfWhatItOnlyBringsAlong` fails, as it should.
- **Traced:** what is marked so above.
- **Hard lines:** no silenced check, no deleted or weakened test, no migration, no secret, no real company
  or person. The file list matches the working tree, and the squash text matches the commit message.
- **Not checked:** the app in a browser, two people changing a project at the same time, how long the new
  pass takes on a large project, and the probes on MySQL.
