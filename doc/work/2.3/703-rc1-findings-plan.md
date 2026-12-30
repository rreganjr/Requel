# #703 The problems found in 2.3.0-rc1

https://github.com/rreganjr/Requel/issues/703

Branch `703-rc1-findings` from `release/2.3`. PR to `release/2.3`. No migration. `2.3.0-rc2` is cut after it. The test that
found them is [`624-rc1-test.md`](624-rc1-test.md).

## Summary

- **An export has every answer and every argument.** Answers and arguments were compared by their text, so a set kept
  only one of those that read the same.
- **An answer someone writes is no longer another question's option.** Writing "Yes" under an issue could give one domain
  question the "Yes" of another, with that one's requirements.
- **A project whose organization is new to the server can be imported,** with its new users.
- **A consistency review lists each item once,** and only what that review found.
- **The Projects page fits a phone.**
- **A page opens with the focus nowhere,** unless it moves the focus itself, and the appearance settings give it back.
- **In the review of a document, the selected item stays in view** beside a long list, and is always one the list shows.
- **A consistency review calls items by their names,** never by a database id, and is told to be short and plain.
- **An upgrade gives new permissions to a user in all their projects.** It gave them in one, so in the others the user
  couldn't propose a model, add to it or approve anything.
- **Spring Boot is 3.5.16,** the last free release of its line. This isn't a finding of the test. It is here because
  `2.3.0-rc2` gets a full test anyway.

Of the problems, the consistency review and the review of a document are new in 2.3. The others are in 2.2.0 too.

## Decisions

Each can be changed before the merge.

1. **An answer, or an argument, is itself and nothing else.** Two are the same when they are the same instance or have the
   same id, as #607 decided for notes and issues. #607 left answers out, because a project shares them by text on purpose.
   It still does: a command that wants to reuse one looks for it with a query.
2. **Arguments too, which wasn't in the first version of the issue.** When a second person wrote "I agree." under an
   answer that had one, it was saved, but nobody saw it and exports left it out. It has the same cause. The ones that
   were hidden show up after the upgrade, because they were always in the database.
3. **The focus is fixed once, for the whole app.** Optimus UI marks every button and drop-down that doesn't say
   otherwise. `ignoreUnsetAutofocus` changes that in the library's own directive, before the app starts. #642 turned it
   off for the two sign-in buttons, and those two settings are gone. A test fails when the library no longer needs it.
4. **A written answer reuses only a plain one, or one its issue has already.** An option of a domain question, and an
   assistant's fix, do something when they are chosen, so another issue's isn't the same answer. The assistants follow
   the same rule. This wasn't in the first version of the issue either: the review of this change found it, and rc1
   shows it.
5. **What was lost stays lost.** A file or baseline that was made without some answers can't bring them back. Nor does
   this change part questions that share an option already, because nothing says which of them it belonged to.
6. **Spring Boot 3.5.14 to 3.5.16, and no further.** Only patch versions change: Spring 6.2.19, Security 6.5.11, Tomcat
   10.1.55, Hibernate 6.6.53, Jackson 2.21.4. Free releases of 3.5 ended in June 2026, so the next step is Boot 4.2, which
   is #705, for 2.4.
7. **The selected item stays when a decision takes it off the list.** Under *To review*, including one removes it there.
   It stays selected, as before, so the decision can be seen and taken back. Only a search or a filter that hides the
   selected one selects another. These two problems were found by importing a real document.
8. **The model gets keys, and the reader gets names.** A consistency review sent each item as `Goal:1395`, by its database
   id. The model sees `Goal:GO-7Q2K9M` now, and is told to write the type and the name. If it writes a ref anyway, the
   server puts the name in its place. Only refs that were sent are replaced, so a number of the document's own, such as
   "US-7", stays. An item's own AI review still gets ids: it is about one item, so it has little reason to use them, and
   there a "Step 3" can't be told from an id.
9. **Permissions are fixed where they are looked up, not in how two stakeholders compare.** Two stakeholders of one user are
   equal in every project. Inside a project that is right, and every other set of them is of one project. Only this query is
   about all projects, so it returns a list. Nothing else changes, and the next start of the server adds what is missing.

## What was wrong

- **Answers.** `ProjectImpl.getAllProjectEntityIssuePositions()` collects them in a `HashSet`. `PositionImpl` compared by
  text, and its hash was the date, creator and text. After an import, all of those are the same for each "Yes" in the
  project. The issues in the file still referred to the ones left out, and an import skips a reference it can't find.
- **Arguments.** `ArgumentImpl` compared by answer and text. Hibernate loads an answer's arguments into a `HashSet`.
- **Written answers.** `EditPositionCommandImpl` looked for a position with the same text in the whole project, of any
  type. With one match it used that, and with several it merged them into the oldest. The options of domain questions are
  such positions. In a project from Web Application, a "Yes" under a goal's issue gave "Should people find the site
  through search engines?" the "Yes" of the question about personal data.
- **Organization.** `ImportProjectStreamingCommandImpl` made it without saving it. `UserAssembler` didn't find it, and
  made it again.
- **Consistency review.** A run finds its earlier findings by the issues it reported. That also found the ones that
  another kind of run made of the same issue, such as an item's own AI review.
- **Projects page.** The search box and the two buttons couldn't wrap.
- **Focus.** `AutoFocus` leaves the `autofocus` attribute off only for `false`, and an input nobody set is `undefined`. A
  browser gives the focus to the first element that has it.
- **Review of a document.** The panel with the selected item was at the top of the page, however far down the list was
  scrolled. With 36 items, choosing one near the end showed nothing. A search changed the list and not the selection, so
  the panel's **Include** was for an item that the list no longer showed.
- **Wording of a consistency review.** The model had nothing but the database id and the name to call an item by, and
  nothing told it to leave the id out. A finding said "Goal 1395", which means nothing to a reader. It was also long, and
  mixed the problem with side remarks that another item had already settled.
- **Permissions after an upgrade.** `StakeholderPermissionsInitializer` gives new permissions at every start to those who
  hold the ones they follow from. `findUserStakeholdersWithPermission` put these people in a `HashSet`, and
  `UserStakeholderImpl` compares by user. So each user was in it once, with one project.

## Steps

1. **`PositionImpl`, `ArgumentImpl`:** `equals`, `hashCode` and `compareTo`. `UnsavedOrder` holds what they share with
   `AbstractAnnotation`, which works as before.
2. **`EditPositionCommandImpl.sameAnswers`** and `CommandBackedAssistantResultApplicator.tryFindPosition` ask
   `PositionTypes.isExactly` what a position is.
3. **`ImportProjectStreamingCommandImpl.resolveProjectOrganization`** saves a new organization and registers it for the
   import.
4. **`AssistantRunReadService.corpusFindings`** leaves out findings that another kind of run made.
   `CorpusAnalysisService` lists each item of an issue once.
5. **`app-data-table.ts`:** the toolbar wraps.
6. **`stray-autofocus.ts`,** called in `app.config.ts`. `appearance-menu.ts` returns the focus when it closes.
7. **`pom.xml`:** the Spring Boot parent.
8. **`document-import-review.ts`:** the panel sticks to the top, no higher than the space above the apply bar. A search or a
   filter selects the first item listed when it hides the selected one. **`review-inspector.ts`:** the text scrolls between
   the name and the buttons.
9. **`CorpusPackBuilder`, `CorpusMembers`:** a member goes by its type and key. **`ItemNames`** puts names in place of refs in
   the issue, its positions and the run's summary. The message for a set that is too large names it too, not its id.
10. **`corpus-relationships.json`,** version 3: names and never refs, two to four short sentences, one problem to a finding,
    and nothing that another item settles. An installation gets it when it starts.
11. **`ProjectRepository.findUserStakeholdersWithPermission`** returns a list.

## Tests

| Test | What it proves |
|---|---|
| `AnnotationIdentityTest` | Two answers, or arguments, with the same text, date and creator are two. The order is as before |
| `ProjectXmlStreamingRoundTripIT.sameTextPositionsOfTwoIssuesSurviveOneImportAfterAnother` | Two imports in a row keep every answer, and each one the file refers to is in it |
| `RestoreBaselineOverProjectIT.questionsWithTheSameAnswersKeepThemThroughARestoreAndItsUndo`, on H2 and on MySQL | A restore and *Before restore* keep the answers, and the "I agree." of two people |
| `DomainOptionApplyIT.anAnswerSomeoneWritesIsNotTheOptionOfAQuestion` | A written "Yes" is its own, two issues still share it, and each question's "Yes" adds what that question adds |
| `CommandBackedAssistantResultApplicatorTest.aSuggestedAnswerReusesOnlyOneThatDoesTheSame` | An assistant's "Yes" isn't an option either |
| `ProjectXmlStreamingRoundTripIT.importsAProjectAndItsUserFromAnOrganizationThatIsNewHere` | One organization is made, for the project and the user |
| `AssistantRunReadServiceTest`, `CorpusAnalysisServiceTest` | Another run's finding is left out, and an item is listed once |
| `stray-autofocus.spec.ts` | Only a control that asks for the focus is marked, and it gets it |
| `projects.e2e.ts` | Nothing on the page runs off a 390 px screen. After a load the first Tab reaches "Skip to content". Escape puts the focus back on the button of the appearance settings |
| `document-import-review.spec.ts` | A search or a filter that hides the selected item selects the first one listed, and none when nothing is listed |
| `ItemNamesTest`, `CorpusAnalysisAssistantTest`, `CorpusPackBuilderTest`, `CorpusAnalysisIT` | The model gets keys and no database id. The issue, its positions and the summary have names. A run again still finds the same issue |
| `ReviewApprovalIT.startupBackfillsEveryProjectOfTheSameOwner` | A start gives an owner of three projects the missing permissions in each |
| `document-import-503.e2e.ts` | Beside 35 items, the whole panel is in view for the last one, above the apply bar. It fails on the build before this |

Also checked on the finished change:

- **Each new backend test fails on the old code.**
- `mvn clean verify` with Docker: 2,281 tests in `requel-app`, no failure, no MySQL test skipped.
- The Angular unit tests: 2,873, no failure. Lint and types are clean.
- The whole Playwright suite on a new database: 372 tests, no retry, no failed call that a test didn't expect.
- **The steps that showed each problem on the rc1 image,** in the new build. On a new install: the file from a new
  organization is imported, a second import keeps all 124 answers, and a written "Yes" leaves the domain's questions
  alone. On an upgraded 2.2.0 database: a restore and its undo keep all 40 answers, and both people's "I agree." show.

Spring Boot 3.5.16 came after those, so these were run again with it:

- `mvn clean verify` with Docker: the same 2,281 tests, no failure, no MySQL test skipped.
- A 2.2.0 database upgrades and starts. The restore and its undo, the import from a new organization and the written "Yes"
  give the same results as above, with no error in the log.

The review of a document came last. Only the Angular side changed, so these were run again with everything in it:

- The Angular unit tests: 2,876, no failure. Lint and types are clean.
- The whole Playwright suite on a new database: 373 tests, no retry, no failed call that a test didn't expect.
- The page at several window sizes, in light and dark, and with an error in the apply bar: the buttons are always in view beside
  the list. On a phone the item takes the list's place, as before.

The wording of the consistency review came after that, and changed only the server:

- `mvn clean verify` with Docker: 2,281 tests in `requel-app`, no failure, no MySQL test skipped.
- How a real model follows the new instructions is for row 3.2 of the rc2 test.

The permissions after an upgrade came last, and changed only the server too:

- `mvn clean verify` with Docker: 2,282 tests in `requel-app`, no failure, no MySQL test skipped.
- A 2.1.0 database with three projects of one user. After an upgrade to rc1, one of them has the 14 new permissions. After
  an upgrade to this build, all three do. When this build starts on the database that rc1 upgraded, the other two get them.

## Out of scope

- **The date an answer was made.** An import still gives answers and arguments the date of the import, as before.
- **A tag that nothing has, in a Gherkin report.** The file has the project and no feature in it. It isn't an error.

## Acceptance

| Criterion | Where |
|---|---|
| An export has every answer of every issue, and no reference to one that isn't in the file | `ProjectXmlStreamingRoundTripIT` |
| A restore and its undo, and two imports in a row, keep every answer | `RestoreBaselineOverProjectIT`, `ProjectXmlStreamingRoundTripIT` |
| Two people's arguments with the same text are both shown and exported | `RestoreBaselineOverProjectIT`, `AnnotationIdentityTest` |
| A written answer never takes the place of a domain question's option | `DomainOptionApplyIT` |
| A project from a new organization is imported, with new users in it, and one organization is made | `ProjectXmlStreamingRoundTripIT` |
| A consistency review lists each item of an issue once | `AssistantRunReadServiceTest`, `CorpusAnalysisServiceTest` |
| At 390 px nothing on the Projects page runs off the side | `projects.e2e.ts` |
| The first Tab goes to "Skip to content", and fields that ask for the focus still get it | `projects.e2e.ts`, `stray-autofocus.spec.ts` |
| Closing the appearance settings puts the focus back on their button | `projects.e2e.ts` |
| A consistency review names its items, and shows no database id | `CorpusAnalysisIT`, `ItemNamesTest` |
| After an upgrade, a user has the new permissions in every project | `ReviewApprovalIT` |
| In the review of a document, the selected item is in view and is one the list shows | `document-import-503.e2e.ts`, `document-import-review.spec.ts` |
