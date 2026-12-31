<!--
  The restructure-import epic and its children, one issue body per block. Blocks are separated by
  a line holding only "---"; each starts with "# <issue title>".
  scripts/create-restructure-import-epic.sh files them: block 1 is the epic, the rest are its
  sub-issues in order, and each child's "Size N." note is its initial Story Points.
-->
# [Epic] Restructure a poorly written requirements document before importing it

A requirements document written by someone still learning the craft imports badly. Requel takes each statement as what the document calls it: a "user story" becomes a story, with its acceptance criteria run into the text, even when it is a business rule in story form. This epic adds a step that restructures such a document before it is imported: decide what each statement is from what it says, give it an owner, merge the copies, and tell the author why. It also makes the import keep the parts of a well-structured document that it drops today.

## Today

Take this from a document about a tool library:

> **US-4** As a member with an overdue loan, I want to be blocked from borrowing, so that the library gets its tools back.
> - Given a member with an overdue loan, when they try to borrow a drill, then the loan is refused.
> - Given any member, when they borrow, then the due date is shown. (per US-2)

Importing it gives a story named for US-4 whose text is the sentence and both criteria. A requirements engineer would read it differently:

- No member asks to be blocked. This is a lending rule, so it is a **goal**, a constraint. The story's own "so that" says whose it is: the library's.
- The rule has no owner. Someone sets the library's lending rules, and the document never names them. That is a **stakeholder** the document left out.
- The first criterion is one path through borrowing a tool, with a particular tool in it: a **scenario** of a use case.
- The second criterion belongs to another story and only points at it.
- "A member with an overdue loan" is the actor Member in a state, not a second **actor**. The import already gets this one right.

A real product requirements document of twelve user stories and 59 acceptance criteria was imported twice.

**As written,** the import made 12 stories, each with all of its acceptance criteria inside its text, and no use case or scenario. It made 3 goals, none with an owner, and no stakeholder. Two outside systems became actors of kind person. A hand review found that five of the twelve stories were not stories, that eight rules took up 24 of the criteria (one written seven times in three wordings), and that five parties whose rules the document stated were never named.

**Restructured by hand,** the same content came through with every type right: 83 candidates, exactly the goals, terms, stories, actors and use cases the document holds, with no duplicates across three parts. What the import has no type for was left out: 10 stakeholders, 22 scenarios, 17 open questions, the owner and relations of every goal, and the 25 notes that say why something was moved. The run reported most of that in warnings, and the warnings are deleted with the session when the import is applied.

So two things are missing. The import can't carry everything a good document says, and nothing turns a poor document into a good one.

## Phases

Each phase is useful on its own. Extracting (#503) and drafting from an idea (#511) keep working as they do now.

1. **Measure first.** Two evaluation documents and a prompt trial outside the server, to find out whether a model restructures well enough before anything is built on it.
2. **Carry more.** The import keeps what a document says and Requel can already hold: stakeholders, goal owners, system actors, constraints and goal relations, every scenario of a use case, open questions, and notes. This improves today's extraction with no restructuring at all.
3. **Restructure.** A new step that rewrites the document before extraction, from MCP, the CLI and the app. The rewritten document is also what the author gets back.

## Decisions

- **Two model calls, not one.** The first call rewrites the document. The second is the extraction that exists, reading the rewrite. The trial above is why: given a restructured document, the extraction typed all 83 items correctly. Each call can be tuned and scored by itself, and the rewrite is a readable result whether or not anything is imported. The cost is a second call, and the link from a candidate to the original words goes through the rewrite.
- **A mode the user picks.** `RESTRUCTURE` beside `EXTRACT` and `PROPOSE`. The import doesn't guess that a document needs it.
- **Type by content.** A heading, a number or a template ("As a...", "Given...", "The system shall...") is the author's label. It is recorded, not trusted.
- **Fill holes, and say so.** The model may add what the document implies: an owner, an actor a step mentions, the use case a set of paths belongs to. Each is marked inferred with its assumption, as in #511. It may not add a number, a policy or an answer. A gap of that kind becomes an open issue.
- **The open issues are the questions.** There are no rounds of questions to the user before the run.
- **Most statements are what they say they are.** The evaluation holds as many good stories as bad ones, and a well-written document must come through nearly unchanged.

## Children

The sub-issues, in order (sizes total 34):

1. Import: evaluation documents and a prompt trial for restructuring (3)
2. Import: stakeholders, goal owners and system actors (5)
3. Import: goal constraints and relations (3)
4. Import: every scenario of a use case (5)
5. Import: open questions, notes and what was left out (5)
6. Import: restructure a document before extracting from it (8)
7. Import: restructure from the app (5)

Children 2 to 5 change the same schemas, the same apply step and the same review, so they run one after another. Child 1 touches none of that and can run beside them.

## Out of scope

- Restructuring a project that already exists. The consistency review (#639) looks at what is already there.
- Rewriting how a requirement is worded when its type is right. The per-type reviews (#263) do that after import.
- Solution elements and model relationships (#587).

## Notes

- Builds on #503 (session, review, apply), #511 (inferred candidates with assumptions), #587 (a note added on apply) and #272 (sources).
- The user guide gets a section on restructuring. It goes in the release's user guide ticket.

---
# Import: evaluation documents and a prompt trial for restructuring

## Summary

Find out whether a model can restructure a poorly written requirements document well enough, before anything is built on it, and set up how that is scored. Phase 1 of the restructure epic. No server change.

## Work

- Two documents about the tool library in `scripts/ai-eval`. One has the faults: rules written as user stories, acceptance criteria that are scenarios, a rule repeated in different words, a rule whose owner is never named, a role in a state, an outside system, a criterion that only points at another story, a contradiction and a gap. It holds as many good stories as bad ones. The other states the same requirements well.
- An expectations file for each: which statement comes back as which type, which copies are merged, which stakeholder and use case may be inferred, which open issues must be raised, and what must not appear (a number or a policy the document doesn't give, a second actor for a role in a state).
- A draft of the restructure prompt, run on both documents through the `claude` and `codex` CLIs from the script.
- The layout of the restructured document: Markdown, a section per type, and for each item what the document called it and why it changed.
- A scoring script for a run: typed correctly, merged, inferred, invented, left out. It also records how long the run took and how long the output is.
- The restructured output is put through today's extraction, and the candidates are counted against the expectations.

## Acceptance criteria

- Both documents and their expectations are in `scripts/ai-eval`, and the script scores a run against them.
- A baseline is recorded for each document, with its run time.
- The well-written document comes back nearly unchanged: no story that reads as a story is reclassified, and no stakeholder is added.
- The write-up says whether to go on, what the prompt still gets wrong, and whether a long document fits in one call.

## Notes

Size 3. Changes `scripts/**` and its documents only. A document restructured by hand in this layout has already been through the extraction: all 83 of its items came back with the right type. Decide at review: whether one faulty document is enough, or a second one in another style (numbered "shall" statements) is needed.

---
# Import: stakeholders, goal owners and system actors

## Summary

A document import drops who a requirement belongs to. Add stakeholders as candidates, put each goal on its owner, and create an outside system as a system actor. Fix the failure story that can't be imported. Phase 2 of the restructure epic.

## Work

- A candidate can be a **stakeholder**: a stakeholder without an account, created with `EditNonUserStakeholder`. In the extract and propose schemas and prompts, the review and the apply step.
- A goal candidate names its **owners**, each a stakeholder or an actor. Applying it adds the goal to each owner, after the owners exist. A goal whose owner was rejected is still created, and its outcome says the owner is missing.
- An actor candidate has a **kind**, person or system. Applying it sets the kind. Today every imported actor is a person.
- A stakeholder candidate that matches a stakeholder already in the project is matched, not created again.
- **Fix:** a story candidate of type Failure fails on apply with "No enum constant ... StoryType.Failure". The schemas and prompts say `Failure`, and a story's type is `Success` or `Exception`. No test imports a failure story. The fault has been there since #503.
- An apply that isn't told to keep what remains deletes the session even when a candidate failed, so the failed candidate can't be retried. Keep the session whenever a candidate failed.
- The review shows a stakeholder, a goal's owners and an actor's kind, and lets each be edited.
- Applying a stakeholder needs `Edit` on stakeholders, and likewise for each type.

## Acceptance criteria

- A document that names who sets a rule imports a stakeholder without an account, with the rule's goal on it.
- A goal whose owner is an actor is added to that actor.
- An outside system named in the document is created as an actor of kind system.
- A story about something going wrong is created, from a document and from an idea. A test applies one.
- An apply in which a candidate failed keeps its session, whether or not it was told to keep what remains.
- A user without `Edit` on stakeholders can't apply a stakeholder candidate.
- Extracting (#503) and drafting from an idea (#511) score no worse on their evaluation than before.

## Notes

Size 5. Seen on a real import through MCP: 10 stakeholders dropped, 34 goals with no owner, 2 outside systems created as people, and 5 failure stories that failed on apply. Decide at review: whether the review and the schemas say Failure or Exception, so there is one word everywhere.

---
# Import: goal constraints and relations

## Summary

A document import brings goals in as a flat list. Mark the ones that are constraints, and keep the relations the document states between goals. Phase 2 of the restructure epic.

## Work

- A goal candidate can say it is a **constraint**. Applying it adds the `constraint` tag, the one a model proposal (#587) already reads.
- A goal candidate lists its **relations** to other goal candidates, using the seven relation types (#257). They are applied after both goals exist, under the rules a relation already has: one from a goal to another, and no reverse of a symmetric one.
- A relation whose other goal was rejected is left out, and the outcome says so.
- The review shows a goal's relations and lets each be removed.
- The prompts say that a relation goes in the relation, not in the goal's text.

## Acceptance criteria

- A rule imported as a constraint has the `constraint` tag.
- "Refines", "Measures", "Depends on" and "Conflicts" stated in a document become relations between the goals that were created.
- A relation whose other goal was rejected is not created, and the result names it.
- No goal's text ends with a list of what it measures or depends on.

## Notes

Size 3. Seen on a real import: every relation among 34 goals was dropped, and one goal's text ended with its "Measures" and "Depends on" lines. This could ride with the child before it, at a size of 8 for the two. Decide at review: whether a quality goal and a measure get a tag of their own, or the `Measures` relation is enough.

---
# Import: every scenario of a use case

## Summary

A document import keeps one scenario for each use case, the main one, and names it after the use case. Import every scenario a use case has. Phase 2 of the restructure epic.

## Work

- A use case candidate carries its **scenarios**: the main one under its own name, and each other path with its name and its steps. Every step has its role, as the main scenario's steps do now.
- Applying the use case creates each accepted scenario and adds it to the use case. The main one stays the primary scenario.
- A story candidate can carry scenarios too, for acceptance criteria that are paths through the story.
- The review shows a use case's scenarios under it. Each can be accepted, rejected or edited.
- A second import of the same document updates the scenarios it made, and doesn't add them again.

## Acceptance criteria

- A use case written with a main path and two other paths is imported with three scenarios, and the main one keeps its name.
- The steps of every scenario have their roles.
- Rejecting one scenario leaves the others to be applied.
- Importing the same document again creates no second copy of a scenario.
- The run no longer warns that only the main scenario was captured.

## Notes

Size 5. Seen on a real import: 22 of 28 scenarios were dropped, and the six main scenarios lost their own names. Decide at review: whether another path records the step of the main scenario it leaves from, and whether a step with the same wording in two scenarios of a use case is one shared step.

---
# Import: open questions, notes and what was left out

## Summary

A document import has no place for a question the document leaves open, or for the reason behind a requirement. What the run couldn't place is reported in warnings that are deleted with the session. Keep all three. Phase 2 of the restructure epic.

## Work

- A candidate can be an **open issue**: the question, the words of the document it comes from, the answers the document supports as positions, and the candidates it is about. Applying it creates the issue on those items, after they exist.
- Any candidate can carry a **note**. Applying the candidate adds the note to the item it creates. Today only a model proposal (#587) leaves one.
- The **assumption** of an inferred candidate (#511) is kept as a note in the same way. Today it is shown in the review and then lost.
- **What was left out** is kept after the session is gone: the run's warnings and the parts of the document no candidate cites. Where they are kept is for the plan: a note on the project, or on the document's source record (#272).
- The review shows an issue with its positions, and a note beside its candidate. Both can be edited.
- Applying an issue or a note needs `Edit` on annotations.

## Acceptance criteria

- A contradiction or a gap in the document is created as an issue on the items it is about, with its positions.
- An issue whose items were all rejected is not created, and the result says so.
- A candidate's note is on the item after the import, and is still there after the session is deleted.
- An inferred candidate's assumption is on the item after the import.
- What the import left out can be read after the session is deleted.
- A user without `Edit` on annotations can't apply an issue candidate.

## Notes

Size 5. Seen on a real import: 17 open questions and 25 notes were dropped, and 27 warnings were deleted with the session. Decide at review: the severity an imported issue gets, and whether it must be resolved.

---
# Import: restructure a document before extracting from it

## Summary

Add a restructure mode to the document import. The document is rewritten first: each statement typed by what it says, each rule stated once, the holes filled and marked. Then the extraction runs on the rewrite. Phase 3 of the restructure epic, without the app.

## Work

- `RESTRUCTURE` beside `EXTRACT`, `PROPOSE` and `MODEL`: in `StartDocumentImport`, REST, MCP and the CLI.
- A bundled definition for the rewrite, from the trial's prompt. Its rules:
  - A heading, a number or a template is the author's label. The type comes from who owns the statement, whether it must always hold or is something that happens, and whether it is a rule or an example of one.
  - A rule stated in several places is written once and names each place. Where the copies differ, it says so.
  - What the document implies may be added: an owner, an actor a step mentions, the use case a set of paths belongs to. Each is marked inferred with its assumption. A number, a policy or an answer may not be added. That gap is an open issue.
  - Anything reclassified, merged, split or inferred gets a short note for the author: what the document called it, what it is here, and why. Anything carried over as written gets none.
  - Every numbered item and bullet of the document is placed, or listed as left out with a reason.
- The session keeps both documents. The extraction, with what children 2 to 5 added, runs on the rewrite.
- The session shows which stage it is in. A failure in either stage leaves the session failed with the reason.
- The rewrite can be read and downloaded from the session as Markdown.
- The server counts how many of the original's numbered items and bullets the rewrite cites, and lists the rest.
- #262's settings apply to the new call.
- The evaluation from child 1 runs against the server, and its baseline is recorded again.

## Acceptance criteria

- A document import can be started in restructure mode from MCP, the CLI and REST.
- A statement the document labels a user story comes back as a goal when it states a rule or a decision, with the party who decided it as owner and not the story's role.
- A role in a state ("with an overdue loan") stays one actor. A role that is everyone ("any user") comes back as an actor only when a use case needs a general one.
- A Given/When/Then path comes back as a scenario of a use case. When the document names no use case for it, the use case comes back too, marked inferred.
- A rule the document states in several places is one candidate, and its note names each place.
- A candidate whose type differs from the document's label shows that label, with a note that says why. A candidate carried over as written has no note.
- A candidate the document does not state is marked inferred and gives its assumption. No inferred candidate gives a number, a time limit or a policy that the document doesn't.
- A gap or a contradiction comes back as an issue that quotes the document, with the answers it supports as positions.
- The session gives how many of the document's numbered items and bullets were placed, and lists the ones left out with their reasons.
- The restructured document can be downloaded from the session as Markdown, with its notes.
- The well-written evaluation document comes through nearly unchanged.
- Extracting (#503) and drafting from an idea (#511) behave as before.
- With remote egress off and a remote provider, the request is refused before any call.

## Notes

Size 8. Needs children 1 to 5. For the tool library example in the epic, the result is a goal "A member with an overdue loan cannot borrow" (was: user story US-4) owned by an inferred stakeholder "Library Board", a scenario "The member has an overdue loan" under the use case "Borrow a tool", no extra actor, and the second criterion left out as a pointer to US-2. Decide at review: what happens to a document too long for one call, since a rule repeated in two parts can only be merged by a call that sees both; and whether the original, the rewrite or both are recorded as the items' source (#272).

---
# Import: restructure from the app

## Summary

Offer the restructure mode in the app: choose it when adding a document, watch it run, and review the result with the rewritten document and its notes at hand. Phase 3 of the restructure epic.

## Work

- The new project wizard's **Add a source** step and a project's import offer the choice to restructure the document first, with a line on when to use it.
- Progress shows the two stages, rewriting and extracting.
- The review shows, for a candidate that was changed, what the document called it and the note that says why. An inferred candidate is marked as in #511.
- The review shows how many of the document's items were placed and how many were left out, and lists the ones left out with their reasons.
- The restructured document can be read beside the candidates, and downloaded.
- Keyboard use and narrow layouts work as in the rest of the review.

## Acceptance criteria

- A user can start a restructure import from the new project wizard and from a project's import.
- A changed candidate shows the document's label for it and its note. A candidate carried over as written shows neither.
- The review gives the placed and left-out counts, and the left-out list.
- The restructured document can be opened from the review and downloaded as Markdown.
- A Playwright spec covers the wizard path and the review.
- An import that doesn't use the mode looks as it does today.

## Notes

Size 5. Needs child 6. Mockups come before the code, as they did for the Domains pages.
