# #718 An import can't update an item that was written in Requel

https://github.com/rreganjr/Requel/issues/718

Branch `718-import-update-unlinked` from `release/2.4`, PR to `release/2.4`. Size 3. No migration, no new command or
endpoint, no change to who may do what.

## Summary

The review of an import says "Updates existing" for a candidate that matches an item by type and name. Applying it
works only when the item came from that document before. Otherwise the apply tries to create a second item with the
same name and fails.

After this change the apply links the item to the document and updates it, in one transaction. If the update is
refused or fails, the link goes too.

A use case is the exception that the issue left open. An update writes its text and its primary actor. It writes the
steps only when that loses nothing a person did on them. Otherwise the steps stay, and the review says so and why.

The plan was changed after the review (`718-import-update-unlinked-review.md`). What follows is what was built.

## What the review found

**The cause.** `DocumentImportService.apply` sends each candidate to `UpsertFromSource` with the document and the
fragment, and without the matched item. `UpsertFromSource` decides by the link between the two. With no link it runs
the edit command without an id, so the edit command creates, and the unique name refuses it. The id it does accept is
only for choosing between items that are already linked: for any other it answers "link it with LinkSource first".
That rule is right for an agent, and it stays.

**Five more things on the same path,** found while checking what an update writes:

1. **An update always sends steps,** an empty list when the candidate has none. For `EditUseCase` an empty list
   deletes every step.
2. **An update always sends a primary actor,** `User` when the candidate names none.
3. **Steps that were edited in Requel are overwritten today.** "Edited since the import" compares a use case's name,
   text and primary actor. Its steps belong to its primary scenario, which has a link and a fingerprint of its own
   (`<fragment>#primary`, since #503), and nothing reads them.
4. **The primary scenario is linked to the document even when the update didn't write it.** A later import would take
   steps that were written in Requel for the document's.
5. **The review shows the current text and not the rest:** not the steps, the primary actor or the story type. And it
   calls a candidate "Unchanged" when the name and text are equal, whatever the other fields say.

**What is fine already.** An update of a goal, story, actor or glossary term writes the name, the text, and for a
story its type and primary actor. Everything else an item has (a term's canonical term, an actor's kind, links, tags,
notes) is left alone, because those edit commands treat a missing field as "leave it". The goals and actors a
candidate names are added, never removed.

**Permissions.** Applying an import needs `Project[Edit]`, which is what recording a source needs. Linking and
updating need `Edit` on the item's type, and both commands check it themselves.

## Decisions

### What an update does to a use case's steps

The first row that fits decides.

| The use case now | The update |
|---|---|
| The candidate has no steps | Leaves the steps, updates the rest |
| It has no steps, and didn't lose any since the last import | Adds the candidate's |
| Its steps were written in Requel, or came from another import | Leaves the steps, updates the rest |
| This part of this document gave it its scenario, and the steps were changed since: the wording of one, who does it, its type, or which there are | Conflict: nothing is written, and an issue has the new wording. The same as for a changed text. Steps written in a use case that the document first gave without any are in this row too |
| Another use case or scenario uses the same scenario | Leaves the steps, updates the rest |
| A step was made into a scenario with steps of its own | Leaves the steps, updates the rest |
| A step that isn't proposed any more has a note or an issue from a person, or an assistant's issue that a person worked on | Leaves the steps, updates the rest. An assistant's untouched issue doesn't count, or an analyzed use case would never be updated |
| None of these | Replaces them |
| The review showed no match, and this part of the document is linked to it (an item renamed since) | Leaves the steps, updates the rest: nobody saw them next to the proposed ones |

The review shows both lists and one sentence on what happens and why. The server writes the sentence, with the rules the
apply uses, so the page can't promise something else. The result says it again.

- **"Would go" means what `EditUseCase` does:** a proposed step with the name of a current one, whatever its case, is that
  step, and keeps what is on it.
- **A step made into a scenario counts whether it would go or not.** When the document still names it, `EditUseCase`
  refuses the plain step, and the whole update would fail.
- **A story that has the scenario as an acceptance criterion doesn't count as using it.** It points to the scenario,
  whatever its steps are.
- **Steps last recorded before 2.4.** The fingerprint of a scenario had only the wording of its steps. It now also has who
  does each step and its type. An old one still compares by the wording, so nothing turns into a conflict that isn't one.
  For such a link a change of the actor or the type **can't be told**, and the steps are replaced. The review says "The
  proposed steps replace the current ones", which is what happens. The next import that writes the steps records them in
  full.
- **A source link on a step isn't looked at.** Only an agent can make one, with `LinkSource`, and the import doesn't know
  what it is for. It goes with the step, as in every `EditUseCase`.
- **Only the import looks at what is on a step.** An agent that sends steps through `UpsertFromSource` gets the conflict,
  and otherwise replaces the steps, as `EditUseCase` does. Its description says so.

Why not replace them after showing both, which the issue also offers:

- Replacing deletes the steps that are gone from the list, with their notes and issues, and Requel can't bring them
  back. Keeping them can be undone: the proposed steps are on the review page to copy from.
- The review can show the lists. It can't show the notes and the work that is on them.
- #713 will import every scenario of a use case and has to decide how each is matched. This rule is the same question
  for the primary scenario, answered in one method (`keepsSteps`), so #713 can widen it.

### How the update happens

1. `Pending` carries the matched item's id. The apply reads the item again. If it was deleted since, the candidate
   creates one, which is what the review shows after a reload.
2. **The item is already linked to this part of the document:** `UpsertFromSource` with its id. The decision is the one
   of today: unchanged, updated or conflict.
3. **It isn't linked:** `RecordSource`, `LinkSource`, then `UpsertFromSource` with its id, in one transaction. The link
   is made without a fragment hash, which reads as "changed", and with the item's fingerprint of this moment, which
   reads as "not edited". So the answer is always an update. That includes a use case without steps that took the name of
   one this document gave, which was renamed: that one's scenario isn't taken for its own.
4. **It isn't linked and nothing would change:** only the link is made, and the outcome is Unchanged with a sentence
   that says so. An edit that changes nothing would still count as an edit of the item.
5. An existing source keeps its locator and title. Only a source that is new gets them, as `UpsertFromSource` does.

`adopt` (#587, an element that a model proposal finds in the project) makes its link with the same helper.

### The other fixes

- An update leaves the primary actor and the story type when the candidate doesn't name one. Creating a use case still
  falls back to `User`.
- `UpsertFromSource` links the primary scenario only when the edit wrote its steps, or created the use case. Otherwise
  it only refreshes a link that is there.
- "Unchanged" also compares what else an apply would write: primary actor, story type and steps.
- The message of a conflict says "Changed since the last import of this document". It said "Edited in Requel", and an
  item can have two documents now, so another import may have changed it.

## Contracts

- `ImportCandidateDto` gets three fields at the end. The shorter constructors stay.
  - `matchedPayload`: the matched item's other fields in the words of a candidate: `primaryActor`, `storyType`
    (`Success` or `Failure`), `steps` (`name`, `actorRole`). Empty for a type that has none, null without a match.
    It is a map, so #711, #712 and #713 can add to it.
  - `stepsKept`: an update leaves the use case's steps.
  - `stepsNote`: what happens to the steps and why, in a sentence for the reviewer. Null unless both have steps.
- `UpsertFromSourceCommand.EditCommandFactory` gets a default method, `writesSteps()`.
- `SourceLinks.fingerprint` of a scenario also covers who does each step and its type. The column and the XML attribute
  are the same, and values from before are still understood.
- The descriptions of `UpsertFromSource` and `ApplyDocumentImport`, which agents read, say what changed.
- No command, input, endpoint, table or XML changes.

## Steps

1. `UpsertFromSourceCommand`, `UpsertFromSourceCommandImpl`, `ProvenanceCommandRegistrar`, `SourceLinks`: the conflict
   for edited steps, and when the primary scenario is linked.
2. `DocumentImportService`, with `MatchedItem` and `StepsKept`: link and update, the steps rule and its reasons, the input
   of an update, the new DTO fields, "Unchanged". Whether an annotation has a person's work on it was known only to
   `assistant-core`. The rule moves to `AnnotationAuthorship` in `annotation-domain`, and `MachineAnnotations` calls it.
3. `ImportCandidateDto`, `QueryDescriptions.GET_IMPORT_SESSION`, the two command descriptions, and the CLI's list of
   candidates.
4. Angular: the models, the inspector (current and proposed steps, actor and story type), the edit dialog.
5. Docs: `AI_ASSISTANT_SETUP.md` (the review and the apply), `local_mcp_bridge.md` (the ingest protocol).
6. Tests, below.

## Test plan

- **`DocumentImportUpdateIT`** (new, H2) and **`DocumentImportUpdateMySqlIT`**, the same tests on MySQL. They store a
  session that is ready for review, so no AI is needed:
  - A goal, a story, an actor and a glossary term written in Requel are updated and linked.
  - An item from another document is updated and linked to both.
  - A use case: its own steps stay with their notes, steps are added to one that has none, the document's own steps are
    replaced, and edited ones make a conflict.
  - The document's own steps stay for a note and for an issue by a person, for an assistant's issue once a person added a
    position, for a step made into a scenario, and when another use case or scenario uses them. An assistant's untouched
    issue doesn't keep them.
  - A changed actor and a changed type are a conflict. A fingerprint from before 2.4 makes no false one.
  - A use case whose own text was changed is a conflict, and the review says so, also when its steps would stay.
  - A use case that took the name of a renamed one is updated, twice in a row. So is a project restored from a baseline.
  - An update that fails after the link was made leaves no link and no source, read from the tables.
  - The same for a user without `Edit` on goals, and for one without `Edit` on the project: refused, and nothing left.
  - A later import of the same document: unchanged, updated, and in conflict after an edit.
  - An item with the same content is linked and not edited.
- **`EntityProvenanceIT`**, which also runs on MySQL: the conflict for edited steps, and a scenario that the edit didn't
  write isn't linked.
- **`MatchedItemTest`** (new, no database): what a matched item has in a candidate's words, and what counts as a change,
  and whose annotations keep a step.
- **`document-import-review.spec.ts`**: both lists of steps, the sentence, the current actor and story type, and the edit
  dialog, with axe on both states and on the dialog.
- **`ImportCommandTest`**: the CLI's line.
- **Playwright** (`document-import-718.e2e.ts`): an item written in Requel is included and updated, and the next import
  of the same document calls it unchanged. Type-checked and linted here, run by CI.

## Out of scope

- Matching by anything other than type and name (the issue says so).
- Linking a match without writing to it: #721. The helper that links is separate, so #721 can call it.
- Scenarios other than the primary one: #713.
- A story of type `Failure` fails on apply, whether it creates or updates: #711 carries that fix, with the decision
  about the word.
- **For Ron, the release notes of 2.4, one line:** "A use case that an agent first ingested before 2.2 can be a conflict
  when its steps are sent, though nobody edited it. Releases 2.2 and 2.3 linked its scenario without recording its steps.
  Nothing is lost." No code can tell those steps from edited ones.
- Two old bugs that the review found, each for an issue of its own:
  - A reviewer's edit of a candidate is dropped, and the result says "Unchanged", when the passage is the same as at the
    last import (`UpsertFromSourceCommandImpl`, the branch for an unchanged fragment). For such a use case the page also
    says "The proposed steps replace the current ones", and they don't. Fixing the bug makes that true.
  - A proposed step with the name of a step that two scenarios share changes it in both, when only its case or its actor
    differs (`ProjectCommandRegistrar.primaryStepsByName`).

## Risks

- **An item edited between the review and the apply.** The review shows the text it read when it was opened. If someone
  changes the text of an item after that, and the item isn't linked to this document yet, the apply overwrites the
  change. **This is new:** before, such an apply failed on the name, so the text stayed. For an item that is linked it is a
  conflict, before and now. The steps of a use case are safe, because the apply looks at them again. Not fixed here: see
  "Decided without Ron", 6.
- **More conflicts for an agent.** `UpsertFromSource` with steps now answers `CONFLICT` when the steps were edited in
  Requel, where it overwrote them before. That is the rule the command already had for every other field. An edit of a
  step's actor or type counts too, also for a scenario that an agent ingested by itself.

## Acceptance criteria

| Criterion | How it is met | Test | Checked |
|---|---|---|---|
| A candidate that matches a goal, story, actor or glossary term written in Requel updates it and links it | `upsertRequirement` links the matched item, then updates it by its id | `DocumentImportUpdateIT.aGoalStoryActorAndTermWrittenInRequelAreUpdatedAndLinked`, and on MySQL | Verified |
| The same when it came from another document; it is linked to both | The same path. The link to the other document isn't touched | `anItemFromAnotherDocumentIsUpdatedAndLinkedToBoth`, and on MySQL | Verified |
| A use case is handled as decided, and no steps are lost without being shown | The table above. The review shows both lists, and the sentence on what happens | `aUseCaseWrittenInRequelKeepsItsStepsAndTheirNotes`, `aUseCaseWithoutStepsGetsTheDocuments`, `stepsFromTheDocumentAreReplacedAndOnesEditedSinceAreAConflict`, `stepsTheReviewDidNotShowStay`, `stepsStayWhenOneThatWouldGoHasANoteOrAnIssueByAPerson`, `anAssistantsIssueKeepsTheStepsOnlyOnceAPersonWorkedOnIt`, `aStepMadeIntoAScenarioKeepsTheSteps`, `aStepWhoseActorOrTypeWasChangedIsAConflict`, `anEditedUseCaseIsAConflictAlsoWhenItsStepsWouldStay`, `stepsRecordedBeforeTheirActorsWereAreComparedByTheirWording`, `stepsThatAnotherUseCaseOrScenarioUsesStay`, `stepsWrittenWhereTheDocumentGaveNoneAreAConflict`, and on MySQL; `document-import-review.spec.ts` for the page. One limit: a changed actor or type of a step last recorded before 2.4 | Verified |
| A refused or failed update leaves no link behind | Source, link and update are in one transaction | `anUpdateThatFailsLeavesNoLinkAndNoSource`, `anUpdateThatIsRefusedLeavesNoLinkAndNoSource` and `aUserWhoMayNotEditTheProjectIsRefusedAndLeavesNothing` count the rows of both tables, and on MySQL | Verified |
| A later import treats the item like any other from the document | The update records the passage and the item's fingerprint, as for a created item | `aLaterImportTreatsTheItemLikeAnyOtherFromTheDocument`, `aUseCaseThatTookTheNameOfARenamedOneIsUpdatedEveryTime`, `aRestoredProjectIsUpdatedLikeTheOriginal`, and on MySQL | Verified |
| The user guide's section on importing a document is right | **Not met by this PR.** See below | | Traced |

### The user guide

`website/guide/ai-review.html` isn't changed here: it goes live when it merges, so it changes in the release's user
guide ticket (row 20 of the release plan, not filed yet). What the section says about an import, against the code after
this change:

- "An import can't update an item you wrote in Requel yourself: exclude that candidate, and change the item on its own
  page." **This is false now** and has to go.
- "A candidate named like an item you already have is shown as an update, with both texts." True, and the review now
  also shows both lists of steps.
- "One that you edited in Requel since is left as it is, and an issue has the new wording." True, and now also when only
  the steps were edited and the new version has steps.

The sentences to put in place of the false one:

> An item you wrote in Requel yourself, or that came from another document, is updated too, and from then on it is
> linked to this document. A use case keeps its steps when replacing them would lose your work: steps you wrote yourself,
> steps with your notes or issues, or steps that another use case uses too. The review shows both lists of steps and says
> what happens to them.

## What was built and checked

All six steps. These were added on the way:

- The steps stay too when the review showed no match, because the item was renamed since.
- The note about kept steps stays on the result when a later apply of the same import links a goal to the use case.
- `MatchedItemTest`, for the comparison that decides whether an update would change anything.
- After the review: the steps stay for what is on them and for who else uses them, who does a step counts as an edit, the
  server writes the page's sentence, and a use case that took the name of a renamed one is no conflict.

The test for "no link is left behind" was checked against a broken version of the code, with the link in a transaction
of its own. It failed on the count of links, one in place of none, so the update does fail after the link was made.

After the review's fixes:

| Gate | Result |
|---|---|
| The touched test classes, and the ones the change can reach (import, provenance, baselines, XML, context packs, annotations, MCP, gateway) | Passed: 64 classes, 761 tests, 116 of them on MySQL. 1 skipped, as before (`ProjectXmlRoundTripIT`). After the last fix (finding 14) only the import's classes ran again: 86 tests, 24 of them on MySQL, all passed |
| `npm run lint` | Passed |
| `tsc --noEmit` for app, spec and e2e | Passed |
| `npm test` | Passed: 2881 tests in 233 files |
| `npx ng build --configuration development` | Passed |

**`mvn clean verify` passed on the finished change** with #705 (Spring Boot 4) merged in, and with Docker: 3,900 tests, 30
skipped, all of them switched off before this change. A test runs 90% of the changed lines, and the floor is 80%. The new tests needed
three edits for #705: `ObjectMapper` and `MySQLContainer` have new packages, and `findAndRegisterModules()` is gone.

The Playwright spec was not run. It is type-checked and linted, and CI runs it. Nobody looked at the page in a browser.

## Decided without Ron

Each of these is a choice made in the overnight run. All but the last can be changed later without a
migration.

**1. What does an update do to a use case's steps?**
Chosen: steps written in Requel stay, and only the document's own unchanged steps are replaced. The table above has every
case. Why: replacing deletes steps with their notes and can't be undone; keeping can. If you would rather replace them
after the review showed both lists: `keepsSteps` in `DocumentImportService` is the only place that decides, and the
review already shows both.

**2. Steps edited in Requel since the import: conflict, or overwrite as today?**
Chosen: conflict, for every caller of `UpsertFromSource`, so also for an agent that ingests through MCP. Why: the
criterion says "in conflict when it was edited since", and a user who edits the steps has edited the use case. If you
want it only for document imports: the check moves from the command to the service, which then has to raise the issue
itself.

A change of a step's actor or type counts as an edit too, since the review. If you choose otherwise, take the two out of
`SourceLinks.fingerprint`.

**3. A match with the same content: update it or only link it?**
Chosen: only link it, and report Unchanged with a sentence. Why: an edit that changes nothing would still give the item
a new version. If you choose otherwise, it is one branch less.

**4. The name matches one item, and this part of the document is linked to another** (one that was renamed since).
Chosen: the item that the review showed is updated. Why: that is what the user included. Today the other one is, which
the review never mentions. The other item keeps its link.

**5. May an update replace the document's own steps when more than their wording would go?**
Chosen: no. They stay when another use case or scenario uses them, when one was made into a scenario, or when one that
would go has a person's note or issue. Why: the criterion says that no steps are lost without being shown, and the review
doesn't show what is on them. The cost: a use case with a note on a step that the document dropped keeps all its steps
until someone removes the note or edits the steps by hand. If you would rather replace the other steps and keep only the
ones with notes: that mixes two lists, and someone has to decide on the order.

**6. Text that someone writes in an item while the review is open is overwritten when the item isn't linked yet.**
Chosen: leave it, and say so under Risks and in the PR text. Why: a fix is more than this ticket. The session would have to
keep a fingerprint of each matched item, recorded when the review showed it: a column on `document_import_candidates`, so
a migration. The apply compares it, and a difference becomes a conflict, or the candidate goes back to the review with the
new text. The second needs a decision on the page too. An item that is linked to the document is already safe.
