# #718 An import can't update an item that was written in Requel: review

- **Reviewed:** the working tree, on top of `release/2.4` at 549ae62d
- **By:** Claude Opus 5.6, January 2, 2027
- **Result:** ready. `mvn clean verify` ran again after the fixes, on top of #705, and passed. The first look said not ready,
  because of finding 1. In the second look, the same day, findings 1 to 3, 5 to 8, 10 and 11 are fixed. 4 and 9 are
  written down for Ron, and 12 and 13 are old bugs to be filed. Two small ones are new and don't block: 14, which is
  fixed since, and 15, which goes with 12

| # | Severity | Finding | Where | Outcome |
|---|---|---|---|---|
| 1 | High | When a new version of the document drops or rewords one of its steps, the notes and issues on that step are deleted with it, and so is a change of its actor. The page says that steps edited since the last import are not replaced | `UpsertFromSourceCommandImpl.java:328`, `SourceLinks.java:49`, `review-inspector.ts:299` | Fixed in this PR, with one limit: who does a step, and its type, can't be told for steps last recorded before 2.4 |
| 2 | Medium | A use case without steps gets a false conflict, on every import, when this part of the document also gave the project a use case that was renamed since | `UpsertFromSourceCommandImpl.java:412` | Fixed in this PR |
| 3 | Medium | Replacing the steps of a use case also replaces them in any other use case with the same primary scenario. The review doesn't say so | `DocumentImportService.java:844` | Fixed in this PR: the steps stay, and the review says why |
| 4 | Medium | Text that someone writes in an item while the review is open is overwritten. Before this change that apply failed and the text stayed | `DocumentImportService.java:801` | Not fixed here. The plan and the PR text name the risk, and the plan has what a fix takes ("Decided without Ron", 6) |
| 5 | Medium | The two command descriptions that agents read don't say what changed | `UpsertFromSourceInput.java:57`, `ApplyDocumentImportInput.java:35` | Fixed in this PR |
| 6 | Low | Steps written in Requel don't always "stay": when the document gave the use case without steps, it is a conflict | `AI_ASSISTANT_SETUP.md:966`, the plan's table, the PR text | Fixed in this PR: the plan's table, the guide and the PR text say so |
| 7 | Low | The commit message says the primary scenario is linked only when the edit wrote its steps. Creating a use case without steps links it too | the commit message | Fixed: the commit message says both |
| 8 | Low | The new user guide sentence isn't in the PR text, which only points to the plan | the PR text | Fixed: the PR text has the sentences |
| 9 | Low | A use case that an agent first ingested before 2.2 can be a conflict whenever steps are sent, though nobody edited it | `UpsertFromSourceCommandImpl.java:406` | Not in this PR. The line for the release notes is in the plan, under "Out of scope", for Ron |
| 10 | Low | "Edited in Requel since it was imported" is also the message when another document's import changed the item | `DocumentImportService.java:924` | Fixed in this PR on the import page. The issue's own text is unchanged |
| 11 | Low | No test for a user without Edit on the project, and no axe check of the "steps stay" state or the changed edit dialog | `DocumentImportUpdateIT.java`, `document-import-review.spec.ts:317` | Fixed in this PR |
| 12 | Medium, old | The reviewer's edit of a candidate is dropped when the passage is the same as last time. The result says "Unchanged" | `UpsertFromSourceCommandImpl.java:317` | Not in this PR: an old bug, to be filed |
| 13 | Low, old | A proposed step with the name of a step that two scenarios share changes it in both, when only the case or the actor differs | `ProjectCommandRegistrar.java:1551` | Not in this PR: an old bug, to be filed |
| 14 | Low | When the steps stay and the use case's own text was also changed since the last import, the page only says that the steps stay. The apply is a conflict and updates nothing | `DocumentImportService.java:873` | Fixed in this PR, after the second look |
| 15 | Low | The page says "The proposed steps replace the current ones" for a candidate that the reviewer edited, when the passage is the same as last time. The apply answers "Unchanged" and replaces nothing. It is finding 12, with a sentence on the page now | `DocumentImportService.java:868` | Not doing it here: it goes with finding 12, and the plan names it there |

## Findings

### 1. What the fingerprint doesn't see is still lost

"Edited since the import" compares a fingerprint of the primary scenario: its name and text, and each step's name and
text. So these don't count as an edit:

- a note or an issue on a step (tried with a note; an issue goes the same way, by the code)
- a step's actor, or its type
- a step that was made into a scenario with steps of its own

Shown with a use case from the document with the steps "picks a tool" and "records the loan". In Requel the second step
got a note and the actor "System". The next version of the document has "picks a tool" and "writes the loan down".

- The candidate has `stepsKept` false, and the page says "The proposed steps replace the current ones, unless those were
  edited since the last import."
- The apply answers `UPDATED` with no message. The step and its note are gone from the database.

With the second step made into a scenario with two steps, the use case loses it too. The scenario isn't deleted, but it
is in no use case any more. The review shows its name among the current steps, and not that it has steps. When the
document still names that step, the apply fails instead, with a message about `stepId` and `isScenario` that means
nothing on the page.

The old code did all of this as well. It is here because this change says it is solved: the plan gives the loss of the
notes as the reason to keep steps, the PR text says an update "only replaces steps it can account for", and the page
makes the promise.

**Smallest fix:** in `keepsSteps`, also keep the steps when one that would go is a scenario, or has a note or an issue
that a person wrote. Issues from the assistants shouldn't count, or a use case that was analyzed would never be updated.
For the step's actor: either compare it, with a fallback for the fingerprints that are stored without it, or change the
sentence on the page to say "unless the wording of a step was edited". Not tried.

**Outcome:** fixed in `keepsSteps`, `MatchedItem.keeps` and `SourceLinks.fingerprint`.

- The steps stay when one that would go has a person's note or issue, or an assistant's issue that a person worked on, and
  when a step was made into a scenario, whether the document still names it or not. The rest of the use case is updated.
- The fingerprint has who does each step and its type, so a change of either is a conflict. One recorded before compares by
  the wording, so it makes no false conflict, and a changed actor can't be told for it. The plan and the guide say so.
- The server writes the page's sentence with the rules the apply uses. For such an old link it says that the steps are
  replaced, which is what happens.
- An agent's `UpsertFromSource` still replaces steps with notes on them. Its description and `local_mcp_bridge.md` say so.
- Tests: `stepsStayWhenOneThatWouldGoHasANoteOrAnIssueByAPerson`,
  `anAssistantsIssueKeepsTheStepsOnlyOnceAPersonWorkedOnIt`, `aStepMadeIntoAScenarioKeepsTheSteps`,
  `aStepWhoseActorOrTypeWasChangedIsAConflict`, `stepsRecordedBeforeTheirActorsWereAreComparedByTheirWording`,
  `aRestoredProjectIsUpdatedLikeTheOriginal`, and `MatchedItemTest`.

### 2. A false conflict that never ends

1. The document gives the project the use case "Borrow a tool". Someone renames it to "Lend a tool".
2. Someone writes a new "Borrow a tool", without steps.
3. The next version of the document matches the new one. The review says it is updated and gets the document's steps.
4. The apply answers `CONFLICT`, "Edited in Requel since it was imported", and so does every later import. The item
   never came from an import.

The old code answered `CONFLICT` here too, about the renamed use case, which was right about that one.

`isPrimaryScenarioEdited` finds a scenario linked to this part of the document, sees that it isn't this use case's, and
answers "edited". The plan says that the update after a new link "is always an update".

**Smallest fix,** tried in a copy: `.orElse(!scenario.getSteps().isEmpty())` in place of `.orElse(true)`. A scenario
without steps has none to overwrite. With it this case is `UPDATED`, twice in a row, and `DocumentImportUpdateIT` and
`DocumentImportIT` pass. It needs a test.

**Outcome:** fixed as proposed, in `SourceLinks.isPrimaryScenarioEdited`, which the command and the review now share. Test:
`aUseCaseThatTookTheNameOfARenamedOneIsUpdatedEveryTime`.

### 3. Another use case's steps change with it

"Lend a tool" was written in Requel, and its primary scenario was set to the one of "Borrow a tool", which the use case
page offers. An update of "Borrow a tool" from the document replaced the steps of both. The review shows the steps as
those of "Borrow a tool" alone. Editing the use case by hand does the same, and so did the old code, but here it is an
import that does it, and the criterion is that no steps are lost without being shown.

**Smallest fix:** keep the steps when another use case or scenario uses the primary scenario. Or name the other use case
in the note under the lists.

**Outcome:** the steps stay, and the review's sentence says "because another use case or scenario uses them too". Test:
`stepsThatAnotherUseCaseOrScenarioUsesStay`, with a use case and with a scenario.

### 4. An edit made during the review

A goal written in Requel was matched, its text was changed while the review was open, and the apply replaced the new
text. The old code failed on the name, so the text stayed. The plan lists this under Risks and says "This was so before
for linked text edits". For a linked item it is a conflict, before and now.

Steps are safe: `keepsSteps` is decided again at the apply.

**Smallest fix:** correct the sentence in the plan, name the risk in the PR text, and file a ticket for a session that
remembers the version it showed.

**Outcome:** not fixed here. The plan's Risks now say that this is new, and the PR text names it. What a fix takes is in the
plan, "Decided without Ron", 6.

### 5. What agents read

`UpsertFromSource` is described to an MCP client by its `@CommandDescription`. It says `CONFLICT` means "the entity was
edited in Requel since". An agent that sends `EditUseCase` with steps can now get it when only a step was edited.
`local_mcp_bridge.md` and the javadoc say so, and no agent reads those.

`ApplyDocumentImport` is described as updating "a candidate already imported from the same document". It doesn't say
that a candidate that matches any other item links and updates it, or that a use case's own steps stay.

**Smallest fix:** a sentence in each.

**Outcome:** both descriptions say it. The one of `UpsertFromSource` also says that steps which aren't listed are deleted
with their notes, and that leaving `steps` out keeps them.

### 6 to 11. Smaller ones

- **6.** A document that names a use case without steps creates it with an empty primary scenario, linked to the
  document. Steps written there afterwards, in Requel or by another document's import, are a conflict when the document
  brings steps. Nothing is lost. The table says such steps stay and the rest is updated. Say it in the table and the
  guide. Linking only when steps were written isn't a small change: the import sends an empty list when it creates, and
  `EntityProvenanceIT.reIngestingATwoTicketSourceCreatesNoDuplicates` expects the link.
- **7.** The plan has it right: "only when the edit wrote its steps, or created the use case".
- **8.** The root `CLAUDE.md` asks for the line to add to the user guide ticket. The sentence in the plan is true, with
  the exception of finding 6.
- **9.** 2.2 and 2.3 linked the primary scenario without a fingerprint when an agent ingested an older use case again
  and nothing had changed. That reads as "edited" now, and it stays so. Nothing is lost: before 2.2 no ingest wrote
  steps, so the steps there are Requel's own. One line in the release notes is enough.
- **10.** An item can have two documents since this change. After document B updated it, a changed document A is a
  conflict, which is right, with a message that blames an edit in Requel.
- **11.** The first was tried here: the apply is refused, and no link, source or text is changed.

**Outcome:** 6, 7, 8, 10 and 11 are fixed, and 9 is a line for Ron in the plan.

- **6** is also a test now: `stepsWrittenWhereTheDocumentGaveNoneAreAConflict`.
- **10:** the message is "Changed since the last import of this document; see issue 5." The text of the issue still says "was
  edited in Requel since". An open issue is found again by its text, so another text would raise a second one for every
  conflict that is open.
- **11:** `aUserWhoMayNotEditTheProjectIsRefusedAndLeavesNothing`, and axe on the "steps stay" state and on the edit dialog.

### 12 and 13. Old bugs, to be filed

- **12.** The same document is imported again, and the reviewer edits a candidate's text and includes it. The passage is
  the same, so `UpsertFromSource` answers `UNCHANGED` and the edit is gone. The old code does the same.
- **13.** The proposed step "Picks a tool", done by the system, matched the step "picks a tool" by name and changed it
  in the other use case too. The old code does the same.

### 14 and 15. Two sentences on the page that don't match the apply (second look)

- **14.** The use case's text was edited in Requel, and a step that would go has a note. The page says that the use case
  keeps its steps because of the note. The apply answers `CONFLICT`, and the document's new text isn't taken either. What
  the page says is true, but the guide says that the rest is updated then. Nothing is lost. **Smallest fix,** not tried:
  in `stepsNote`, look at the use case's own link first, and answer `STEPS_CONFLICT` when it was edited.
- **15.** Name it in the issue for finding 12. Fixing that one makes the sentence true.

**Outcome of 14:** fixed as proposed. The sentence changed too. The page also shows it for an "Unchanged" candidate whose
steps stay, and there the old one promised an issue that the apply doesn't raise. It now ends with "If the document has a
new wording, an issue gets it." Test: `anEditedUseCaseIsAConflictAlsoWhenItsStepsWouldStay`, with the same passage and with
a new one, on H2 and MySQL.

**Outcome of 15:** not doing it here. The plan names it with finding 12, under "Out of scope".

In every other case that was tried, the page says what the apply does: steps from elsewhere, a changed wording, a changed
actor or type, a note, a step made into a scenario, a shared scenario, steps where the document gave none, and a plain
replacement.

## The contract of UpsertFromSource

It is right to ship in 2.4. `RELEASE_PROCESS.md` keeps a changed or removed command for a major release. No input,
output field or status changed here. `CONFLICT` was always an answer a caller had to handle, and the rule is the one the
command already had for every other field.

| Caller | Affected |
|---|---|
| `upsertGoalFromRequirement`, and the CLI's goal upsert | No. Only a use case has a primary scenario |
| The gateway client and the MCP tools | They pass the status through |
| The two MCP prompts that ingest | They already say to report a conflict and not to overwrite |
| The Angular app | It never calls the command |
| An agent that sends `EditUseCase` with steps | Yes: a conflict where its steps used to win. Finding 5 |

**The limit that is left (second look):** an agent that sends steps through `UpsertFromSource` still deletes the steps it
doesn't list, with their notes, and gets `UPDATED`. That is acceptable. The criterion is about the import, where a person
reviews. Here the caller writes the list itself, as with `EditUseCase`, and nothing about it changed since 2.3. The
command's description now says it, and how to avoid it: leave the steps out.

## Acceptance criteria

| Criterion | Test | Result |
|---|---|---|
| A goal, story, actor or term written in Requel is updated and linked | `DocumentImportUpdateIT.aGoalStoryActorAndTermWrittenInRequelAreUpdatedAndLinked` | Met. Verified on H2 and MySQL |
| The same for an item from another document, linked to both | `anItemFromAnotherDocumentIsUpdatedAndLinkedToBoth` | Met. Verified on H2 and MySQL |
| A use case is handled as decided, and no steps are lost without being shown | `aUseCaseWrittenInRequelKeepsItsStepsAndTheirNotes`, `aUseCaseWithoutStepsGetsTheDocuments`, `stepsFromTheDocumentAreReplacedAndOnesEditedSinceAreAConflict`, `stepsTheReviewDidNotShowStay` | Met for steps written in Requel. Not met for findings 1 and 3, which are fixed since |
| A refused or failed update leaves no link behind | `anUpdateThatFailsLeavesNoLinkAndNoSource`, `anUpdateThatIsRefusedLeavesNoLinkAndNoSource` | Met. Verified on H2 and MySQL |
| A later import treats the item like any other from the document | `aLaterImportTreatsTheItemLikeAnyOtherFromTheDocument` | Met, except finding 2, which is fixed since |
| The user guide is right | None | Left to the user guide ticket, as the root `CLAUDE.md` says |

## The tickets that build on this

Nothing here has to be undone. Three have to change what it does:

- **#721** decides that a match with a domain's item links and doesn't overwrite. After this change that item is
  overwritten, so #721 needs a branch in `upsertRequirement`. `linkToSource` is separate and can be called for it. The
  link alone isn't enough: a later version of the document would update a linked item that nobody edited. Until #721 is
  in, an import that matches a domain's item replaces its text.
- **#713** imports every scenario of a use case. `keepsSteps` and `stepsKept` answer for the primary one only, and
  `stepsKept` is one yes or no for the candidate. Both tickets are for 2.4, so the field can still change.
- **#711 and #712** can add to `matchedPayload`, which is a map.

Nothing in #714, #715, #716, #722 or #726 conflicts with it.

## What was checked

**Verified**

- The touched tests on this working tree, in a copy: 96 in `DocumentImportUpdateIT`, `DocumentImportUpdateMySqlIT`,
  `DocumentImportIT`, `ModelProposalIT` and `EntityProvenanceIT`, 7 in `MatchedItemTest` and 21 in `ImportCommandTest`.
  All passed, none skipped.
- The new tests against the old main code. 11 of 13 in `DocumentImportUpdateIT` fail, 2 in `EntityProvenanceIT`, and 5
  in `document-import-review.spec.ts` against the old components. The two that pass are right to: a refused update and a
  match that was deleted left no link before either.
- Findings 1, 2, 3, 4, 6, 9, 10, 12 and 13, and the first half of 11, with tests written for this review, on H2. All but
  6 and 11 were also run on the old code.
- A project restored from a baseline: its next import isn't a false conflict.
- A user with Edit on use cases and not on scenarios can have steps written by an import. `EditUseCase` allows the same.
- The reports of the author's full build: 291 tests on MySQL, none skipped.

**Traced**

- The transaction. Each candidate has one of its own, and the nested commands join it. None of the commands on this path
  opens another. The failure is caught outside the transaction, after the rollback.
- Permissions. Linking needs Edit on the item's type, recording a source needs Edit on the project, and the apply asks
  for the second first. `AuthorizationIT` has no case for an import. The refusal is tested in `DocumentImportUpdateIT`.
- The page. Both lists are ordered lists under headings, in a region that takes the focus, and they stack on a narrow
  screen. The note is text. No shared component was added, so the inventory needs no row.
- The Playwright spec against `requel-angular/e2e/CLAUDE.md`, the fixture and the test ids.
- No silenced check, weakened test, edited migration, secret or real name in the change, the commit message or the PR
  text.

**Not checked**

- The Playwright spec and the page in a browser.
- The findings on MySQL.
- The full build, `npm test` and the coverage figure. They were not run again.

## The second look

Only the fixes, in a fresh copy of the working tree, on H2.

**Verified**

- The touched tests: 23 in `DocumentImportUpdateIT`, 29 in `DocumentImportIT`, 8 in `ModelProposalIT`, 33 in
  `EntityProvenanceIT`, 9 in `MatchedItemTest`, 21 in `ImportCommandTest`, and 20 in three classes that
  exercise `MachineAnnotations`. All passed.
- The cases of the first look again, and five new ones. Findings 1, 2 and 3 are gone: the note, the nested scenario and
  the other use case's steps are still there after the import.
- **An analyzed use case is still updated.** The real assistants ran on its steps and left four issues. The next version
  replaced the steps. The assistants ran again, and the version after that replaced them too.
- **The old fingerprints.** For a domain's goals, actors, terms and use case the old and the new code give the same value.
  For its scenario they differ, and the old one doesn't read as edited. Nothing that came from the domain reads as edited.
- An agent's scenario with named actors and step types is updated on the second ingest, and isn't a false conflict.

**Traced**

- For the other kinds, a story, a stakeholder, a solution element and a relationship: only the branch for a scenario
  changed.
- `MachineAnnotations` keeps its three methods, and each calls the same code in `AnnotationAuthorship`. Its two users are
  unchanged.
- The dependencies. `AnnotationAuthorship` uses the annotation interfaces and `platform-identity`, which
  `annotation-domain` already depends on. No pom changed.
- The author's reports: `DocumentImportUpdateMySqlIT` and `EntityProvenanceMySqlIT` passed after the fixes.

**Not checked**

- The full build since the fixes, the Playwright spec, and the page in a browser.
