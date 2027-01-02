# #706 A complex-sentence issue offers only "Ignore this word."

https://github.com/rreganjr/Requel/issues/706

Branch `706-ignore-sentence` from `release/2.4`. PR to `release/2.4`. No migration, no change to the XML format, no change
to the Angular app.

## Summary

- **A complex-sentence issue offers "Ignore this sentence."** The word checks still offer "Ignore this word.", and the
  glossary check "Ignore this phrase."
- **An open issue from before gets the new position when its check runs again,** and loses the old one. The old one stays
  on the word issues that share it.
- **An ignored sentence stays ignored,** also in a project that was imported from an older export or restored from a
  baseline.
- **Both hold for an older issue that quotes several sentences too.** The check no longer reports such an issue, so an open
  one stays beside the issues for its sentences, with the new position. Who resolved one isn't asked about its sentences
  (`Decided without Ron`, no. 3).
- **What people wrote under the old position stays in view,** and keeps the issue from being removed, as before.

## What the review found

- `LexicalComplexityAssistant` copied `IGNORE_WORD_MSG` from the word checks. That is the whole of the wrong text.
- **The issue's note is partly out of date.** It says a new text alone would leave two positions on an open issue. Since
  #459, a run takes the assistant's positions that it no longer offers off an open issue
  (`CommandBackedAssistantResultApplicator.prunePositionsNotReported`), and since #486 a shared one leaves that issue
  only. So in the plain case the new text is enough.
- **It isn't enough in two cases.** That step keeps a position when a person wrote an argument under it, or when its
  creator isn't an assistant.
  - A project's issues share one "Ignore this word.", so one argument under it, on any issue, keeps it on every
    complex-sentence issue.
  - After an import, the person who imported is the creator of every position.

  Such an issue would have two ignore positions, an imported one as soon as its check finds it again (see below). **Ignore**
  in the bulk actions skips an issue that has two.
- **Nothing finds an ignore by its text.** `FindingResolutionTrackingCommandHandler`, the bulk actions, the "ignored
  findings" list, the Angular app and the MCP tools go by the type, `IgnorePosition`. Only the assistants write the text,
  and only `V21` reads it, which has run already.
- **An ignored sentence with no record of the ignore is raised again.** The record (`ignored_findings`) is kept per
  entity since 2.0. An export from 1.x has none. A word issue survives that, because `EditLexicalIssueCommand` finds the
  old issue by its word. A complex-sentence issue has no word, so nothing finds it, and a second one is raised beside the
  resolved one. An open issue from an import is doubled in the same way: its position belongs to a person now, so the check
  doesn't clear it.
- **The check has reported one sentence at a time since 2.0.0.** The code that makes the text and the key of the finding is
  the same in 2.0.0, in 2.3.0 and now (**Traced**). The check of 1.x could quote a text of several sentences in one issue. It
  made the nine in `doc/samples/Requel.xml`, and six of them do. The check never reports those again, so its run doesn't
  reach them by itself.
- The old `LexicalAssistant` in `project-jpa` has the same text in its `.properties` file. It is the fallback from before
  the assistant SPI, and its entities are all dispatched through the SPI now.

## Decisions

1. **The text changes in one place,** `LexicalComplexityAssistant`. The finding's key doesn't have it, so every ignore
   that was recorded still counts.
2. **An open issue has one ignore position, the one its check offers.** `EditIgnorePositionCommand` sees to it, because it
   is what puts that position on the issue. Another ignore position on the same issue:
   - is taken off this issue only, when other issues have it too. It stays on those, with its arguments. The new position
     gets a copy of each argument that a person wrote there, with its author, date and level. So the issue shows what it
     showed, and an assistant still can't remove it (#270). Several issues can leave the old position for the same new one, so
     an argument with the same author, level and text as one that is there isn't copied again. The date isn't compared,
     because an import gives each argument a new one.
   - is merged into the new one, when no other issue has it. What people wrote under it moves along.
     `AnnotationRepository.mergeDuplicatePositions` does that since #284.
3. **The plain "Ignore this word." of a 1.x file counts as one,** when the check now offers another text. 1.x had no type
   for it, and an import doesn't give it one. Who wrote it isn't asked, as `V21` didn't, because after an import the
   person who imported is the creator. On a word issue nothing changes.
4. **A resolved issue is left alone.** It keeps the position it was resolved with, and gets no second one.
5. **An issue without a word is found again by its text.** `EditLexicalIssueCommand` looks for a lexical issue on the same
   entity with exactly the same text, as it looks for a word. The text holds the sentence and the property. A person's own
   issue is never taken: `AnnotationRepository.findLexicalIssueByText` looks at lexical issues only. A copied item, which
   has the issues of the original, keeps one issue for its sentence by the same lookup.
6. **Every open issue of the check on the element that is checked gets the new position,** also one that the run doesn't
   report. `LexicalComplexityAssistant` recognizes it by what it is: a lexical issue without a word, with the check's text and
   "Ignore this word." It names the issue in the action, the applicator looks whether the element still has it, and decision 2
   does the rest. The issue isn't closed or changed in another way, and a later run doesn't remove one that quotes several
   sentences.
7. **A resolved issue that quotes several sentences counts as the ignore of each of them.** The check splits the quoted text
   as it splits the property, and doesn't report a sentence that is in there as a whole, in the same property.

## Contracts

| | Before | After |
|---|---|---|
| Position of a complex-sentence issue | `IgnorePosition`, "Ignore this word." | `IgnorePosition`, "Ignore this sentence." |
| `EditIgnorePositionCommand` on an open issue | Adds the position | Adds it, and replaces any other ignore position. What people wrote under that one is under the new one too |
| `EditLexicalIssueCommand` with no issue and no word | Always makes an issue | Reuses the lexical one with the same text on the entity |
| `AnnotationRepository.mergeDuplicatePositions` | The caller passes positions with one text, lowest id first | The first one wins, and the texts may differ |
| Assistant result for a resolved issue | Adds the ignore position again | Leaves it out |
| A position action with `legacyAnnotationId` | The entry isn't read | The position goes on the issue with that id, if it is on the run's element. Otherwise the action is skipped |
| A sentence that a resolved issue quotes among others | Reported | Not reported |

No API, permission, table, XML element or setting changes.

## Steps

1. The plan, and tests that fail on the code as it is.
2. **`LexicalComplexityAssistant`:** the text.
3. **`EditIgnorePositionCommandImpl`:** one ignore position on an open issue.
4. **`CommandBackedAssistantResultApplicator`:** no ignore position for a resolved issue.
5. **`EditLexicalIssueCommandImpl`, `AnnotationRepository`:** the lookup by text.
6. The comments that name the texts: `IgnorePosition`, `EditIgnorePositionCommand`, `LegacyLexicalIssues`.
7. **`LexicalComplexityAssistant`, and the applicator for a position on an issue that is there already:** decisions 6 and 7.
   Added after the first look of the review.
8. `mvn clean verify`, with Docker running.

## Test plan

| Test | What it proves |
|---|---|
| `LexicalComplexityAssistantTest` | The position says "Ignore this sentence." Which older issues get it, and which sentences an older ignore covers: whole ones, in the same property |
| `LexicalSpellingAssistantTest`, `LexicalVagueWordAssistantTest`, `LexicalGlossaryTermAssistantTest` | The other three texts are as before |
| `CommandBackedAssistantResultApplicatorTest` | A position that names an issue by its id: on the run's element, on another one, gone, and a note |
| `ComplexSentenceIgnoreIT`, on H2 | Open issues from before, ignored issues from before, files from before, a restored baseline, a copied goal, a person's issue with the same text, and what people wrote under the old position |
| `ComplexSentenceIgnoreMySqlIT` | The same cases on MySQL 8.4 with the Flyway schema, and four checks at once |
| `ComplexSentenceSampleIT`, on H2 | The nine issues of `doc/samples/Requel.xml`, which 1.x made, with the real parser: left open, and ignored first |
| `IgnoredFindingTest.anIgnoredComplexSentenceStaysIgnored` | An ignore of today, with the real parser and dictionary |

`ComplexSentenceIgnoreIT` runs the real assistant, run worker, applicator and commands. Only the parser is a stand-in,
because no MySQL test can load the dictionary in reasonable time.

## Out of scope

- **#707,** the link from a word issue to its place in the text.
- **The user guide.** It has its own ticket. It doesn't name the position today.
- **The old `LexicalAssistant`.** See `Decided without Ron`.

## Risks

- **An argument is about one issue, and is shown on all that share the position.** That was so with the old position, and it
  is so with the copy: every complex-sentence issue of the project that has the new position shows it. Each of them then counts
  as one that a person worked on, as before, so the check doesn't remove it when its sentence is gone.
- **Two runs at once** can both change the shared position. It has a version, a run holds the project's lock while it
  saves, and a stale one is tried again (#279, #495). Nothing new is needed.

## What was built

As planned. The tests changed two things in it:

- The creator of an old position is not asked, in decision 3. The first version asked for an assistant, and the import case
  showed why that isn't enough.
- A case for a copied goal was added.

The review (`706-ignore-sentence-review.md`) changed three more: the lookup by text looks at lexical issues only, the
comments on the merge say that the first position wins, and there are tests for an issue that a person wrote, for the author of
an argument that moves, and for the last issues that leave the old position at the same moment.

**Decisions 6 and 7 came after it.** The first version left an older issue about several sentences as it was, so criteria 3
and 4 didn't hold for one. The two rules are 39 more lines of code in the check and the applicator.

**The second look found what they broke** (findings 5 to 8). Now arguments are copied, an older issue about one sentence isn't
kept for good, and the applicator checks the issue that an action names.

**The third look changed how a copy is recognized** (finding 9): by author, level and text, and no longer by the date. Its other
three findings are about this plan.

## Checked

**The new tests on the old code:** 11 of the 16 cases on H2 fail, 12 of 17 on MySQL, and the two that check the text with a
unit test and with the real parser. The five that pass are about issues that were resolved already. The reviewer ran this, on
the tests as they were before the review's own were added.

**With only the text changed,** 7 of the 15 still fail: an argument under the old position (shared, or its own), a position
that a person made, an ignore from a 1.x file, both import cases, and an issue that was resolved another way. The open issue
of the plain case passes, which confirms what the review says about #459.

**With the whole change,** and with #705, #708, #718 and #720 merged in: `mvn clean verify` passed, with Docker running: 4,034
tests, no failures, 30 skipped. None of the skipped ones is in a class that this ticket changed. The tests ran 86 of the 88
new and changed lines of the backend (97.7%). Of the other two, they ran one branch and not the other.
`ComplexSentenceIgnoreIT` has 30 cases, `ComplexSentenceIgnoreMySqlIT` 32, on MySQL 8.4, and `ComplexSentenceSampleIT` 2.

**What the tests of the review's findings prove:**

- The case with a person's issue fails when the lookup looks at all issues, as it first did.
- Both tests of the sample fail without decisions 6 and 7, and so do two each in `ComplexSentenceIgnoreIT` and
  `LexicalComplexityAssistantTest`. One more was added after that.
- On the code before the fixes for findings 5 to 8, seven cases of `ComplexSentenceIgnoreIT` fail on H2, two of
  `CommandBackedAssistantResultApplicatorTest` and one of `LexicalComplexityAssistantTest`.
- On the code before the fix for finding 9, `aLevelThatWasChangedSinceTheCopyIsNotLost` and
  `anArgumentIsNotCopiedAgainWhenItsDateDiffersFromTheCopy` fail, on H2 and on MySQL 8.4. The other cases pass.

**Not run:** Playwright and the Angular gates. Nothing under `requel-angular/` changed, and no Playwright spec names the text.

## Acceptance

| Criterion | How | Test | Mark |
|---|---|---|---|
| The position says "Ignore this sentence." | The text in `LexicalComplexityAssistant` | `LexicalComplexityAssistantTest.theIssueOffersToIgnoreTheSentence`, `ComplexSentenceIgnoreIT.aNewIssueOffersToIgnoreTheSentenceAndAWordIssueTheWord`. With the real parser: `IgnoredFindingTest.anIgnoredComplexSentenceStaysIgnored` | **Verified** |
| Spelling and vague-word issues still say "Ignore this word.", and glossary ones "Ignore this phrase." | Not changed | `LexicalSpellingAssistantTest`, `LexicalVagueWordAssistantTest`, `LexicalGlossaryTermAssistantTest` | **Verified** |
| An open issue from before the change has one ignore position after the check runs again, with the new text | `EditIgnorePositionCommandImpl.replaceOtherIgnorePositions`, the lookup by text, and decision 6 | `ComplexSentenceSampleIT.theOpenIssuesOfTheSampleAllGetTheNewPosition`. `ComplexSentenceIgnoreIT`: `anOpenIssueFromBefore...`, `issuesThatShare...`, `anArgumentUnder...` (2), `anOldPositionThatAPersonWrote...`, `anOpenIssueOfAnOlderExport...` (2), `anOpenIssueAboutSeveralSentences...`, `twoIssuesThatLeave...`, `theLastIssueThatLeaves...`, on H2 and MySQL. `ComplexSentenceIgnoreMySqlIT.checksAtTheSameTime...` (2). One that no run reports any more: `anArguedIssueStays...` (3) | **Verified** |
| An issue that was ignored before stays ignored | The key of the ignore is as it was, a resolved issue is left alone, the lookup by text, and decision 7 | `ComplexSentenceSampleIT.nothingNewIsRaisedWhenTheIssuesOfTheSampleWereIgnored`. `ComplexSentenceIgnoreIT`: `anIssueIgnoredBefore...`, `anIssueIgnoredInAnOlderExport...`, `anIssueIgnoredInA1xExport...`, `anIgnoredIssueStaysIgnored...` (2, restored baselines), `theSentencesOfAnIgnoredText...`, `whoIgnoresTheWholeTextLater...`, on H2 and MySQL | **Verified** |
| A test covers the text of the position | | The unit tests of the four checks | **Verified** |

**For which issues criteria 3 and 4 hold:** all that the check raised, in any release.

- **Since 2.0.0** each is about one sentence.
- **Before 2.0.0** one could quote several. **Verified** on the nine in the sample, which 1.x made.
- **Also when no run reports the issue any more,** because its sentence was edited or an older resolved issue quotes it. If
  somebody worked on it, it stays open, with the new position. If nobody did, the check removes it.
- **A double that 2.x raised beside an ignored issue about one sentence** stays open, with the new position, until somebody
  ignores it or its sentence is edited.
- **In a database that was upgraded from 1.x** the same rules apply (**Traced**: `V21` records an ignore only where the
  assistants had a finding, and 1.x had none, so what finds the issue is its text). An open issue there that nobody
  discussed is removed, and its sentences are reported, as since #268.

`anIssueIgnoredInA1xExport...` and `anOpenIssueOfAnOlderExport...` use an export of today in the form of 1.x.

## Decided without Ron

1. **Is an ordinary user story a complex sentence?** The check is left as it is.
   - *Why:* it would change what the check finds, and no criterion asks for it. Leaving it is the choice that is easy to
     change later.
   - *What was measured,* with the real parser. The check counts how deep the parts of a sentence are nested, and reports
     more than 12. Five sentences in this form and three that aren't:

     | Depth | Sentence |
     |---:|---|
     | 5 | As a member, I want a receipt. |
     | 10 | As a member, I want to book a drill, so that I can use it on Saturday. |
     | 14 | As a treasurer, I want to export the fees that members paid last month, so that I can send them to the accountant. |
     | 17 | As a volunteer, I want to see which tools are overdue, so that I can call the members who have them. |
     | 18 | As a member, I want to book a tool online, so that I know it is there when I come to the shed. |
     | 6 | Members can book a drill online. |
     | 8 | The system lets a volunteer mark a tool as broken. |
     | 11 | The member gets a mail when the tool that they booked is back in the shed. |

     So a short user story passes, and one with a clause inside its "so that" or "I want" part doesn't.

   - *If Ron wants it:* recognize "As a ..., I want ..., so that ..." by its words, and measure "I want ..." and "so that ..."
     each on its own, against the same 12. It would go in `LexicalComplexityAssistant`, and the keys of the ignores stay as
     they are. The depth of the parts wasn't measured. A higher number for the whole form is simpler, but it lets every
     sentence written that way be deeper than others. Either way it is a small ticket of its own.
2. **When does an open issue get the new text?** When its check runs again: after an edit, or with **Re-run
   checks** on the project's assistants page. Until then it shows the old one.
   - *Why:* the other way is a migration that rewrites data, which was ruled out.
   - *If Ron wants it at once:* a migration that gives each project an "Ignore this sentence." and moves the open
     complex-sentence issues to it. The code stays the same.
3. **What about an older issue that quotes several sentences?** An open one gets the new position and stays open. A resolved
   one counts as the ignore of each sentence that it quotes.
   - *What happens,* with the real parser on the nine complex-sentence issues of `doc/samples/Requel.xml`, six of which quote
     several sentences. The reviewer measured the first two columns:

     | The nine issues | Before | First version | Now |
     |---|---:|---:|---:|
     | Left open: get "Ignore this sentence." | 0 | 3 | 9 |
     | Left open: keep "Ignore this word." | 9 | 6 | 0 |
     | Left open: new issues beside them | 11 | 8 | 8 |
     | Ignored first: new open issues beside them | 11 | 8 | 0 |

   - *Why:* criteria 3 and 4 make no exception for such an issue.
   - *What it means:* who resolved an issue about a whole text isn't asked about each of its sentences. Any resolution counts,
     not only an ignore: one that was resolved with "I will rewrite it." hides its sentences too. That is how an issue about
     one sentence works. If a run of 2.x raised one of the sentences since, and nobody worked on it, the next check takes that
     issue away. If somebody worked on it, it stays open, and is marked "May no longer apply". A sentence that is added or
     changed later is reported.
   - *What stays:* an open older issue stands beside the issues for its sentences, as before this change, until somebody
     resolves it.
   - *If Ron wants it gone:* take it off when its sentences are reported on their own. It needs a rule for an issue that
     people discussed, so it is a ticket of its own.
   - *If Ron wants each sentence raised once more after an ignore:* take out decision 7. Nothing else depends on it.
4. **What happens to an argument under the shared old position?** It stays with the word issues, and the new position gets a
   copy of it, with its author, date and level. An argument of an assistant isn't copied.
   - *Why:* nothing says which issue it was written for, so it has to stay on both. The first version didn't copy it, and then
     the issue counted as one that nobody worked on: when its sentence was edited, the check removed it. The review found that.
   - *What it means:* one argument is in the database twice, and later changes to one aren't made to the other. The copy is in
     the name of who wrote the original.
   - *When one of the two is changed or deleted,* and another issue leaves the old position after that:
     - A copy that somebody deleted comes back.
     - A copy with a corrected text or level stays, and the argument as it was comes back beside it.
     - A corrected original comes beside the copy of what it was. So no correction is lost, and the older words stay too, until
       somebody deletes them.
   - *What it costs:* two arguments with the same author, level and text count as one. The new position shows one of them, and
     when the last issue leaves the old position, only that one is left. After an import that can be two people's "I agree".
   - *If Ron wants both kept:* let each copy stand for one original, and count them. That is a few more lines in
     `EditIgnorePositionCommandImpl.takeArgumentsAlong`, and wasn't tried. Comparing the date too doesn't do it: after an import
     an argument and its copy can have dates that differ by a millisecond, and then the argument is there twice.
   - *If Ron doesn't want the copy:* an open issue with such an argument would have to keep "Ignore this word.", which
     criterion 3 doesn't allow.
5. **Does an issue that is ignored already get the new text?** No. It keeps the position it was resolved with.
   - *Why:* the position is part of the record of who decided what.
   - *If Ron wants it:* the same migration as in 2, for resolved issues too.
6. **`doc/samples/Requel.xml` keeps "Ignore this word." on its nine complex-sentence issues.**
   - *Why:* it is an export of an older project, and a real example of one. The first check after an import replaces the
     position on all nine.
   - *If Ron wants it changed:* one new `<ignorePosition>` in the file, and nine references to it.
7. **The old `LexicalAssistant` keeps its text.**
   - *Why:* its entities go through the newer checks now, so nobody sees it.
   - *If Ron wants it gone:* taking the class out is a ticket of its own.
