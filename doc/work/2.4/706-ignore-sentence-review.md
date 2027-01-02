# #706 A complex-sentence issue offers only "Ignore this word.": review

- **Reviewed:** the working tree of `706-ignore-sentence`, on top of `release/2.4` at 549ae62d
- **By:** Claude Opus 5.6, 2027-01-02. It didn't write the change.
- **Result of the third look, the same day:** findings 5 to 8 are settled. An issue that somebody argued about stays in every
  case that was tried. Four new findings (9 to 12): one medium, about how a copied argument is recognized, and three about the
  texts.
- **Result of the second look, the same day:** not ready. The four findings below are settled. But the check can now remove
  an open issue that somebody argued about (finding 5), and an issue that nobody works on can stay for good (finding 6). See
  "Second look".
- **Result of the first look:** not ready. It said that the code did what the ticket asks and lost nothing. Finding 5 shows
  that the second half wasn't right. The plan, the commit text and the PR text said that files and databases from 1.x were
  covered, and for most of the old issues in the repository's own sample that isn't so (finding 1). The sections say what was done.

| # | Severity | Finding | Where | Outcome |
|---|---|---|---|---|
| 1 | Medium | An older issue that quotes a text of several sentences isn't matched. It keeps "Ignore this word.", and a sentence of an ignored one is raised again. The texts say that both are solved | `EditLexicalIssueCommandImpl.java:128`, the plan, lines 145-149 and 190-192, the commit and PR texts | Fixed in this PR: both rules were added, and the texts say what they do |
| 2 | Low | The contract of `mergeDuplicatePositions` says "sharing text" and "lowest id". The new caller does neither | `AnnotationRepository.java:57`, `PositionMerger.java:36-47`, `EditIgnorePositionCommandImpl.java:108` | Fixed in this PR: both comments |
| 3 | Low | A person's own issue with the same text and a lower id hides the check's issue, which is then raised a second time | `EditLexicalIssueCommandImpl.java:129` | Fixed in this PR, with a test |
| 4 | Low | Four things that the plan relies on have no test | `ComplexSentenceIgnoreIT.java`, `ComplexSentenceIgnoreMySqlIT.java` | Fixed in this PR: three tests. Not doing the fourth, a second guard |
| 5 | High | The check removes an open issue that a person argued about. Its argument sits under the "Ignore this word." that other issues share, so it leaves the issue, and then the issue counts as one that nobody worked on | `LexicalComplexityAssistant.java:223`, `EditIgnorePositionCommandImpl.java:103-106` | Fixed in this PR: what people wrote is copied, with a case for each row |
| 6 | Medium | An older issue that nobody worked on is no longer cleared once it has today's position: on a copied element, and after a restore | `LexicalComplexityAssistant.java:150` | Fixed in this PR, with a case for each |
| 7 | Low | A position action can name any annotation by its id, and nothing checks it. No model can use that today | `CommandBackedAssistantResultApplicator.java:871-873` | Fixed in this PR, with unit tests |
| 8 | Low | The commit and PR texts don't say that the second rule also removes open issues. The plan doesn't say that any resolution counts, not only an ignore | the commit and PR texts, the plan's "Decided without Ron" no. 3 | Fixed in this PR: the texts |
| 9 | Medium | Whether an argument was copied already is decided by author, date and text. A level that was changed since is lost when the last issue leaves the old position, and after an import the argument can be there twice | `EditIgnorePositionCommandImpl.java:138-142` | Fixed in this PR: by author, level and text, with a case for each. What that costs is in the plan's no. 4 |
| 10 | Low | A copy that a person deletes or corrects comes back when the next issue leaves the old position | the plan's "Decided without Ron" no. 4 | Fixed in this PR: the plan says it, as it is after finding 9 |
| 11 | Low | An issue that somebody argued about is marked "May no longer apply" when an older issue that quotes its sentence is resolved | the plan's no. 3 | Fixed in this PR: the plan says it |
| 12 | Low | A double of an ignored issue that 2.x raised stays open | the plan, "For which issues criteria 3 and 4 hold" | Fixed in this PR: the plan says it |

## 1. Older issues about a text of several sentences

Today's check reports one sentence at a time. An older one quoted the whole text of the property. `findByText` wants exactly
the same text, so it finds an old issue only when that text was one sentence.

`doc/samples/Requel.xml` has nine complex-sentence issues, and six of them quote several sentences. The two exports in the
older form under `modules/requel-app/src/test/resources/xml/` have the same six. Why they quote the whole text wasn't looked
into.

Shown with a scratch test: import the sample, run the real check with the real parser on the nine entities, before and after
the change. **Verified.**

| The nine issues | Old code | With the change |
|---|---|---|
| Left open: get "Ignore this sentence." | 0 | 3 |
| Left open: keep "Ignore this word." | 9 | 6 |
| Left open: new issues beside them | 11 | 8 |
| Ignored first: new open issues beside them | 11, on 8 entities | 8, on 5 entities |

So the change makes this better, and nothing worse. What is wrong is what the texts say:

- The plan, "Decided without Ron" no. 5: "the first check after an import replaces the position". It does for three of nine.
- The plan, under "Acceptance": "the same lookup closes it", about a database upgraded from 1.x. Only for a text of one
  sentence.
- The rows of criteria 3 and 4, and the PR's "one in the form of 1.x". The test behind them takes an export of today, with
  one sentence, and takes the new elements out. It isn't what 1.x wrote.
- The commit text: "one that was ignored in a 1.x file was raised again", as if that is over.

**Smallest fix:** say in the three texts that an old issue is found again when it quotes one sentence, and that one about
several keeps its position while its sentences are reported on their own. Put it under "Decided without Ron": an ignore of a
whole text doesn't say which of its sentences was meant, so raising them once more can be defended.

**A bigger one, if Ron wants it:** count a resolved older issue as the ignore of each sentence that its text holds. That is a
ticket of its own.

**Outcome:** the bigger one too, in this PR. First only the texts were corrected. But then criteria 3 and 4 didn't hold for
these issues, so two rules were added, the plan's decisions 6 and 7:

- An open issue of the check that still has "Ignore this word." gets the new position, also when the run doesn't report that
  issue. It stays open beside the issues for its sentences.
- A resolved one that quotes several sentences counts as the ignore of each of them, as a whole and in the same property.

On the nine issues of the sample (`ComplexSentenceSampleIT`, and the scratch test above run again by the author): left open,
all nine get "Ignore this sentence.", with eight new issues beside them as before. Ignored first, nothing new is raised.
**Verified.** The plan has it under "Decided without Ron", no. 3, with what taking the second rule out means.

## 2. The contract of the merge

`AnnotationRepository.mergeDuplicatePositions` and `PositionMerger` say that the positions share their text, come ordered by
id, and that the lowest id wins, "so a lookup and a merge can never disagree". The new caller passes two different texts, and
the winner is the new position, which mostly has the higher id. It works, because the code takes the first of the list
(**Traced**, and the merge is **Verified** on MySQL). The next reader of that contract may add a check or a sort that breaks
it. The log line also calls them duplicates.

**Smallest fix:** say in both comments that the first one wins, and that a caller may pass another text on purpose (#706).

**Outcome:** done in both, and the log line no longer says "duplicate".

## 3. A person's issue with the same text

`findByText` asks for the lowest id among all issues with the text, and looks at the type afterwards. When a person's own
issue has the lower id, the lexical one beside it isn't found, and the check raises a third. The person's issue isn't touched.
**Verified** with a scratch test on MySQL. It takes somebody who writes the check's sentence word for word, so it is rare.

**Smallest fix:** look among the lexical issues only, as `findLexicalIssue` does, and add a case for it.

**Outcome:** done. `AnnotationRepository.findLexicalIssueByText` takes the place of `findByText`.
`ComplexSentenceIgnoreIT.anIssueThatAPersonWroteIsNeverTaken` is the case. It fails on the first lookup: the check's issue is raised a second time.

## 4. What no test covers

- That an argument keeps its author when it moves. It does: **Verified** with two authors on MySQL.
- Several checks at once when only sentence issues share the old position, so the last one has to delete it. The existing test
  keeps a word issue on it. It works: **Verified**, four checks at once, five rounds on MySQL. Every run succeeded, the old
  position was gone, no join row or position was left over, and the four issues shared one new position.
- "Never one that a person wrote" (finding 3).
- The `!issue.isResolved()` in `EditIgnorePositionCommandImpl`. With it taken out, all 16 cases still pass, because the
  applicator doesn't call the command for a resolved issue. It is a second guard, and harmless.

**Smallest fix:** a case for each of the first three.

**Outcome:** done: `anArgumentUnderAPositionOfItsOwnMovesToTheNewOneWithItsAuthor`, with two authors,
`ComplexSentenceIgnoreMySqlIT.checksAtTheSameTimeDeleteTheOldPositionThatNobodyHasAnyMore`, one round of four checks, and the
case of finding 3. The second guard stays without a test. It is there for a caller other than the applicator.

## The questions that the review was given

- **A position that other issues share** is never deleted or changed for them. It leaves this issue only. With the size check
  taken out, five cases fail. The word, vague-word and glossary checks each offer one text. A glossary issue has no property
  and the others do, so two checks don't meet on one issue (**Traced**).
- **A position that only this issue has** is merged. Its arguments move with their authors. Its own text and author are lost,
  which is what "one ignore position" means.
- **MySQL:** the unlink and the delete both go through the position's version, and a stale run is tried again (**Traced**).
  For the runs, see finding 4.
- **The lookup by text** searches only the entity's own annotations, in the same project. The other checks word their issues
  differently, so it can't take one of theirs, or one of another entity. It walks some tens of annotations, and only for a
  finding that isn't recorded yet, as the lookup by word does (**Traced**, not measured on a large project).
- **"A resolved issue gets no second ignore position"** touches only the four word and sentence checks. The AI assistants,
  the step checks and the domain questions don't send an ignore that way (**Traced**). Without that guard three cases fail.
- **An ignored issue stays ignored** on the same database, from a 2.x export and after both restores (**Verified** by the
  ticket's tests). From an older file: finding 1.

## Size

The change is bigger than the ticket's size of 2, and most of it is needed. The text alone leaves seven of fifteen cases
failing (the author's log). Criterion 3 needs the replacement, and criterion 4 the guard for resolved issues. The lookup by
text isn't only for 1.x: without it four cases fail, one of them a goal that is copied in the same project.

One piece could be left out: the clause for a plain "Ignore this word." (`IGNORE_TEXT_IN_1X`). It serves only files in the
form before the typed position. Two cases fail without it, and both import such a file. It is a few lines, and it can stay.

## Acceptance criteria

| Criterion | Test | Result |
|---|---|---|
| The position says "Ignore this sentence." | `LexicalComplexityAssistantTest.theIssueOffersToIgnoreTheSentence`, `ComplexSentenceIgnoreIT.aNewIssueOffersToIgnoreTheSentenceAndAWordIssueTheWord`, `IgnoredFindingTest.anIgnoredComplexSentenceStaysIgnored` | **Verified.** All three fail on the old code |
| The word checks say "Ignore this word.", the glossary "Ignore this phrase." | `LexicalSpellingAssistantTest`, `LexicalVagueWordAssistantTest`, `LexicalGlossaryTermAssistantTest` | **Verified.** Each asserts the exact text. They pass on the old code too, as they should |
| An open issue from before has one ignore position, with the new text | Seven cases of `ComplexSentenceIgnoreIT`, `ComplexSentenceIgnoreMySqlIT.checksAtTheSameTimeLeaveTheOldPositionToTheWordIssue`. Since finding 1: `ComplexSentenceSampleIT`, and a case about several sentences | **Verified** |
| An issue that was ignored stays ignored | Five cases of `ComplexSentenceIgnoreIT`, and the copied goal. Since finding 1: `ComplexSentenceSampleIT`, and a case about several sentences | **Verified** |
| A test covers the text | The unit tests of the four checks | **Verified** |

## What was checked

**Verified**

- **The final tests on the old main code:** 11 of 16 fail on H2, 12 of 17 on MySQL 8.4, and the two tests with the unit and
  the real parser. This time the copied goal is in it, and the two open cases of an older export fail for the right reason.
- **The author's `mvn clean verify`,** from its log: it started after the last change to the code, 3,798 tests, no failures,
  30 skipped, none of them in a class that changed. It wasn't run again.
- **With one guard at a time taken out,** on H2: the numbers are above.
- The scratch runs of findings 1, 3 and 4.
- No silenced check, no edited migration, no weakened test, and no real name or secret in the change or its texts.

**Traced:** the retry of a stale run, who sends an ignore, what the lookup costs, and a database upgraded from 1.x.

**After the fixes for all twelve findings,** and with #705, #708, #718 and #720 merged in, not by the reviewer: `mvn clean
verify` passed, 4,034 tests, no failures, 30 skipped, none of them in a class that changed. The tests ran 86 of the 88 new and
changed lines of the backend (97.7%). `ComplexSentenceIgnoreIT` has 30 cases, `ComplexSentenceIgnoreMySqlIT` 32, on MySQL 8.4,
and `ComplexSentenceSampleIT` 2.

**Not checked:** a real upgrade from 1.x with a check after it, the app in a browser, Playwright, the time on a large project,
and a person who resolves an issue at the moment that a check replaces its position.

## Second look

- **Reviewed:** the working tree again, after the fixes and with the plan's decisions 6 and 7
- **By:** the same reviewer, 2027-01-02

**Findings 1 to 4 are settled.** The two rules cover the older issues about several sentences, both comments say that the first
position wins, the lookup searches lexical issues only, and the three tests are there.

The scratch cases below ran on H2, with the stand-in parser of `ComplexSentenceIgnoreIT`, on three versions of the code:
`release/2.4`, this change without decisions 6 and 7, and this change. **Verified.**

| What happens to the open issue | `release/2.4` | Without the rules | Now |
|---|---|---|---|
| Argued about under the shared position, then its sentence is edited | Stays | Stays | **Removed** |
| The same, with a check in between | Stays | **Removed** | **Removed** |
| Argued about under the shared position, and an ignored older issue quotes its sentence | Stays | Stays | **Removed** |
| Argued about under a position that only this issue has, then its sentence is edited | Stays | Stays | Stays |
| A person added a position, and an ignored older issue quotes its sentence | Stays | Stays | Stays |
| Nobody worked on it, and an ignored older issue quotes its sentence | Stays | Stays | Removed, as the plan says |

### 5. An issue that somebody argued about is removed

`MachineAnnotations.hasHumanDiscussion` is what keeps such an issue. It looks at the positions of the issue and the arguments
under them. #270 made that a criterion: an annotation with an argument by a person is never retired by itself.

- Before this change, the argument under "Ignore this word." kept the issue.
- Decision 6 now gives every open issue the new position, also one that the run doesn't report. The old position is shared
  with a word issue, so it is unlinked, and the argument goes with it.
- Later in the same run, the clean-up finds an issue of the check with no word of a person on it, and removes it.

So a project of today is hit, not only an old one: somebody argues about a complex sentence, then edits it, and the issue is
gone. With decision 7 it goes while the sentence is still there. The argument isn't deleted, but all that is left of it
stands under a word issue.

The second row of the table comes from decision 2. It was there at the first look, which missed it.

**Smallest fix for the first and third row:** decision 6 is for issues from before 2.0, and those have no source. Leave out the
ones that have: `&& !MachineAnnotations.isAssistantSourced(issue)` at line 223. Tried in a copy: both issues stay, and the 21
cases and the two of the sample pass. Such an issue keeps "Ignore this word." when no run reports it, as on `release/2.4`. One
that the run does report still gets the new position, the ordinary way. The commit text says "every open issue", and changes
with it.

**For the second row** there are two ways, and it is a choice:

- Copy the arguments of people to the new position when the old one is shared, with their author and date. The issue keeps its
  discussion. The plan's no. 4 didn't want to write in a person's name.
- Leave it, and say in no. 4 that such an issue is removed once its sentence changes. Today it says that nothing is deleted.

Add a case for each row. `anArgumentUnderTheSharedPositionStaysWithTheWordIssue` stops before the sentence is edited.

**Outcome:** the copy, for all three rows. What people wrote under a shared position is copied to the new one, with author,
date, level and text. What an assistant wrote isn't copied. The originals stay where they are.

- Three cases of `ComplexSentenceIgnoreIT`, `anArguedIssueStays...`, each end after the edit of the sentence, on H2 and MySQL.
  The issue is open, has "Ignore this sentence." as its only position, and the argument is under it. All three fail on the code
  that this look reviewed.
- Several issues leave the old position for the same new one. `twoIssuesThatLeaveASharedPositionCopyItsArgumentOnce` is the
  case. The last one to leave is merged, and would bring the original to its copy. So the command deletes that original first
  (`theLastIssueThatLeavesASharedPositionDoesNotDoubleItsArgument`).
- The condition on the source isn't in the code. With the copy in place the three cases pass without it (**Verified**), and
  with it an issue that no run reports any more would keep "Ignore this word.", which criterion 3 doesn't allow.

### 6. An older issue that nobody worked on stays

Since #268 the check removes an open issue that has no source when nobody discussed it. Line 150 makes an exception for every
such issue that has "Ignore this sentence.", because "an earlier run kept it". Two others have that position too:

- **A copy of an element.** Both elements have the same issue. The check of the first takes the issue off that one, and then
  still gives it the new position. So the check of the second keeps it, beside the issue for its sentence. On `release/2.4` it
  is removed. The plan says that such an issue is removed, under "For which issues criteria 3 and 4 hold".
- **A restored baseline.** Its issues have no source. When a sentence is edited before the first check, its issue stays open,
  and nothing marks it as out of date. On `release/2.4` it is removed. A restore queues the checks itself, so this takes an edit
  that is faster, or a check that was off.

**Verified** for both. **Smallest fix:** make the exception only for an issue that quotes several sentences. Tried in a copy: it
mends the second, and the unit test needs an issue about several sentences where it has one. For the first, the position must
not be given when the issue has left the element (finding 7).

**Outcome:** done. `aRestoredIssueThatNobodyWorkedOnGoesWithItsSentence` and
`anOldIssueThatNobodyWorkedOnIsRemovedFromACopyToo` are the cases, and both fail on the code that this look reviewed.

### 7. The id in a position action

`applyPosition` takes the issue with the id in `legacyAnnotationId`, whatever it is.

- **A model can't reach it.** `DefinitionExecutorAssistant` and `CorpusAnalysisAssistant` write the metadata of a position
  themselves: nothing, or a fixed `kind`. What a model answers goes only to issues and notes, under fixed names, and those
  don't read this entry. The MCP draft is never applied. Only `LexicalComplexityAssistant` sends it, with ids from the element
  that it was given (**Traced**).
- **But the applicator is where a result is checked,** and the removal beside it does check: that it is an issue, open, and
  nobody's. Here the id of a note would end the run with a `ClassCastException`, and the id of another project's issue would be
  taken.

**Smallest fix:** skip it unless it is an issue that is still on the element of the run. Don't put that element in `targetRef`:
then the applicator records a finding with the position's id where an annotation's id belongs. A unit test in
`CommandBackedAssistantResultApplicatorTest` is missing, also for an issue that is gone.

**Outcome:** done. `applyPosition` looks for the id among the issues of the run's element. The unit tests have a note, an issue
of another element, an id that is gone, an element that can't be loaded, and a resolved issue. `targetRef` stays empty.

### 8. What the texts leave out

- When somebody ignores an older issue, the next check removes the open issues for its sentences. The plan says so. The commit
  and PR texts don't.
- Any resolution counts, not only an ignore: an older issue that was resolved with "I will rewrite it." hides its sentences too
  (**Verified**). That is how an issue about one sentence works, so it can stay. The commit and PR texts say "resolved", but
  the plan's no. 3 speaks only of a person who ignored.

**Smallest fix:** a line for each.

**Outcome:** done, in the commit and PR texts and in the plan's no. 3.

### Is that removal what the ticket asks?

Not by its words. Criterion 4 is about the issue that was ignored, and an open issue that 2.x raised since isn't that one. It
follows from not reporting the sentence: the ordinary clean-up takes every issue that a run no longer reports and nobody worked
on. Keeping it would leave an open issue for a sentence that counts as ignored. So it can be defended, the plan puts it to Ron,
and taking out decision 7 takes it back. It needs finding 5 fixed first, because "nobody worked on it" isn't true today.

### What the rules can't touch

- A resolved issue, a note, and an issue of another check: they take only an open `LexicalIssue` without a word, with exactly
  the text of this check (**Traced**, and the unit test has a case for most).
- An issue of another project (**Traced**). One on another element only when both elements share it (finding 6).

### The tests

**Without decisions 6 and 7,** three of the 21 cases in `ComplexSentenceIgnoreIT` fail: two that the plan counts, and
`whoIgnoresTheWholeTextLaterIsRidOfItsSentencesToo`, which was added after. **Verified.** The two of `ComplexSentenceSampleIT` and
two of `LexicalComplexityAssistantTest` fail as the plan says, from the author's log.

**Not checked:** the coverage of the new lines, which needs the full gate, the scratch cases on MySQL, and the real parser in
them.
