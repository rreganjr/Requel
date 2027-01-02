<!--
  The domains epic and its children, one issue body per block. Blocks are separated by a line
  holding only "---"; each starts with "# <issue title>". Block 1 is the epic, the rest are its
  sub-issues in order, and each child's "Size N." note is its initial Story Points. The
  "labels:" comment under a title holds that issue's labels and is not part of its body. The two
  later phases are described in the epic and have no blocks: they need design first.

  Filed on January 1, 2027 by scripts/create-domains-epic.sh: the epic is #719, and its children
  are #720 to #726, in the order below.
-->
# [Epic] Domains that the analysis can use
<!-- labels: enhancement, ai-assistants -->

A domain is a starter for a kind of project: its goals, actors, stories and use cases, and questions whose answers add more. One domain ships, Web Application, and the only thing that uses a domain is the step that adds it to a project. This epic makes domains something the document import uses: it matches what a document says to what the domain already knows, and it shows what the document leaves out. It also adds domains, lets one be made from a project, and fixes what a trial found.

The trial is written up in `doc/work/2.4/domains-trial.md`.

## Today

- **The import knows only names.** Extracting from a document, or drafting from an idea, is given the names of the items a project has. It gets no text, no questions, and nothing that says an item came from a domain.
- **Names alone already help.** A real product requirements document was imported twice. Into an empty project it gave 3 goals and 10 actors, all of them people, and the story that states a product rule served no goal. Into a project that had a draft domain, it gave 13 goal candidates, 4 of them matched to the domain's goals, and 4 new actors, with the document's other roles mapped to the domain's actors. The same story now served the domain's constraint. This is one run each.
- **A domain's questions show what a document leaves out.** The document answered four of the draft domain's seven questions. The other three stayed on the project as open issues.
- **Two things a domain file says are dropped when it is used,** with no warning: a use case's other scenarios, and the link from a stakeholder or an actor to a goal that an answer adds.
- **Domains are linked only by item names.** Two domains on one project share an actor when both give it the same name, and both asked the project about search engines.
- **A domain is written by hand.** It is a file, or a draft of one edited in the app. Nothing makes a domain from a project, so a domain can't be kept current from documents.

## Phases

Each phase is useful on its own.

1. **What the file says is what a project gets.** The two fixes, in one ticket.
2. **The import uses domains.** It is given the project's domains, it can answer their questions from the document, and it can say which domains fit a document.
3. **A domain made from a project.** What a domain knows can then be kept in a project, and kept current there from documents and tickets.
4. **More domains.** Gated Content Site and Content Recommendations.
5. **Links between domains.** Not designed yet.
6. **More for an organization's own domain.** Not designed yet.

## Decisions

- **Nothing from a domain enters a project unasked.** It arrives as a question, or as a candidate a person accepts. The risk is an import that bends a document to fit the domain.
- **A match links; it doesn't overwrite.** When a document's statement matches a domain's item, the item keeps its text and the document's wording is kept beside it. In the trial, accepting a match would have replaced the domain's general text with the document's.
- **One answer to a question.** A question is an issue that one position resolves. A choice that isn't exclusive is written as separate yes-or-no questions.
- **What an organization knows is kept as a project, and its domain is made from the project.** Decided on January 1, 2027. A project already has the import, sources, review and approval. A domain that is grown directly would need all of them again.
- **A category for a domain waits for the links between domains,** where it has a use.

## Children

The sub-issues, in order (sizes total 31):

1. Domains: what a domain file says is what a project gets (5)
2. Domains: the import sees the project's domains (5)
3. Domains: answer a domain's questions from a document (5)
4. Domains: make or update a domain from a project (5)
5. Domain: Gated Content Site (3)
6. Domain: Content Recommendations (5)
7. Domains: suggest domains for a document or an idea (3)

Children 1, 4, 5 and 6 change the domain copier, the domain editor and the domain files, and nothing in the import, so they can run beside the import's tickets. Children 2, 3 and 7 change the import, and take their turn with the tickets of #709.

## Later phases

### Links between domains

Gated Content Site builds on Web Application, and the file can't say so. It repeats that domain's names and texts by hand, and a change to a name in either file breaks the match without a word.

What it needs:

- A domain names the domains it builds on, and refers to their items instead of repeating them.
- Adding a domain adds the ones it builds on, or asks.
- A question that another domain on the project already asks is not asked twice.
- An answer can bring a domain in: "Do people sign in?" could offer Gated Content Site.
- A category, for browsing and for suggesting domains.

To decide: how an item of another domain is named, what happens when that domain gets a new version, and whether the offline checker can check across files.

### More for an organization's own domain

A company has business rules, stakeholders and technology constraints that hold for everything it builds. As a domain, they fill in context when a document is imported: a statement in the document is matched to a rule the company already has, with its owner, and a document that breaks a rule gets an issue.

The children above are enough to start one:

- The knowledge is kept in a project, and updated there from documents and tickets. The domain is made from it (child 4).
- The domain's base set is small: the stakeholders, and the rules that hold for everything.
- The rest is grouped under questions, one for each area of the business or the system, such as "Does this project touch billing?" The answer "Yes" adds that area's rules, actors and constraints.
- When a document is imported, the import proposes those answers from what the document says (child 3). A project gets the rules of the areas its documents touch, and no others.

This has not been tried.

What that leaves:

- **Items that are matched and not copied.** The import sees only the rules that are in the project. A rule under a question nobody answered is not matched. A reference set would let the import match a document against every rule of the domain, and bring in the ones it matched.
- **A scope.** Everyone signed in can read every domain. That is enough on a server one organization uses. On a shared server, an organization's domain has to be readable by its own people only.
- **A place to live.** Such a domain is private. Its file and its project are kept by the organization, and never belong in this repository.

## Out of scope

- More than one answer to a question.
- Editing a domain's questions from a project.
- Solution elements and model relationships in the new domains. The format has them (#645), and the two new domains don't need them yet.

## Notes

- Builds on #513 (domains), #646 and #647 (editing and open-text questions), #503 and #511 (the import) and #709 (restructuring).
- #718 comes first for child 2: an item that came from a domain counts as written in Requel, and today an import can't update one.
- The user guide gets a section on what a domain does for an import. It goes in the release's user guide ticket.

---
# Domains: what a domain file says is what a project gets
<!-- labels: bug -->

## Summary

Two things a domain file can say are dropped when the domain is used. A stakeholder or an actor loses a goal that an answer adds, and a use case loses every scenario but its main one. Both files pass the schema and the checker, and nothing says that anything was dropped.

## How to see it

**A goal that an answer adds**

1. Load a domain with a stakeholder and an actor in the base set, each listing two goals: one in the base set, and one that only the answer "Yes" adds. `doc/work/2.4/domains-trial.md` has the file.
2. Add the domain to a new project. The stakeholder and the actor each have the base goal.
3. Answer "Yes". The second goal is in the project. Neither the stakeholder nor the actor has it.

**A use case's other scenarios**

1. Load a domain whose use case has a main scenario and two others (`<additionalScenarios>`).
2. Add it to a new project.

The project has all three scenarios. The use case has the main one, and the other two are in no use case. Their steps read "Primary actor signs in at the gate", because a scenario outside a use case has no primary actor.

Both seen on 2.3.0.

## Cause

- `DomainBundleCopier.links()` links a container to the goals, actors and stories it lists, for the items copied in that step, and skips one the project doesn't have yet. When the goal arrives with a later answer, nothing goes back to the containers that list it. Goal relations are already linked from both sides.
- `DomainBundleCopier` creates a use case and sets its primary scenario. It never reads the use case's other scenarios.

## Work

- When a goal, an actor or a story is copied, link it to every container in the project that the domain says holds it: a stakeholder's or an actor's goals, and a story's or a use case's goals, actors and stories.
- The same when a later version of a domain is added to a project that has the earlier one.
- Copy a use case's other scenarios with it, and add each to the use case.
- A use case the project already has gets the scenarios it lacks. None is removed or replaced.
- A scenario the project already has with other steps gets the "different steps" issue, as the main one does (#581).
- The checker refuses a use case that lists a scenario the file doesn't have.
- The domain editor keeps a use case's other scenarios when a draft is published, and `getDomain` shows them.
- `doc/guides/DOMAINS.md`: say under "Answering a question" that an item reaches the items that list it, whichever came first, and describe the other scenarios in the use case's row.

## Acceptance criteria

- A goal added by an answer is on each stakeholder and actor that lists it in the domain and is in the project.
- It works in either order: the owner first, or the goal first.
- Answering the same question again adds no second link.
- A use case with a main scenario and two others arrives in a project with all three, and the steps of the other two read with the use case's primary actor.
- A use case that was in the project gains the scenarios it lacked and loses none.
- Publishing a draft from the editor keeps the other scenarios.
- A test covers a stakeholder, an actor, a story and a use case.
- Web Application loads as before.

## Notes

Size 5. One ticket, because both fixes are in `DomainBundleCopier`. No change to `domain.xsd`: the file can already say both. In the draft Gated Content Site domain, five of six constraints are added by answers, so today almost none of them can have an owner. #713 closes the scenario gap for a document import.

---
# Domains: the import sees the project's domains
<!-- labels: enhancement, ai-assistants -->

## Summary

Give the document import the domains a project has: their items with their texts, and their open questions. A candidate that says what a domain's item says is matched to it, and accepting the match links the two without rewriting the domain's text.

## Work

- A context provider for the extract and propose runs, and for the restructure run (#715): the items in the project that came from a domain, with their texts, and the project's open domain questions with their answers. It has a budget, and says what it left out.
- The prompts: match a statement to a domain's item when it says the same thing, and say so. Don't bend a statement to fit one.
- A matched candidate says which item it matches and why, in the review. It is told apart from a candidate that updates an item from an earlier import.
- Accepting a match keeps the domain item's text. The document's wording is kept as a note on the item, and the item is linked to the document as a source.
- A story or a use case from the document can serve a domain's goal and use a domain's actor.
- The project's settings for what may be sent to a provider (#262) apply.
- The evaluation documents of #710 are run with and without a domain, and both results are recorded.

## Acceptance criteria

- A rule the document writes as a story comes back matched to the domain's goal for it, when the domain has one.
- A role the document names in other words is matched to the domain's actor, and no second actor is proposed.
- Accepting a match leaves the domain item's text as it was, and the document's wording is on the item as a note.
- A statement the domain has nothing for comes back as it does today.
- A project with no domain imports as it does today.
- The recorded evaluation shows the result with and without a domain.

## Notes

Size 5. Needs #718. In the trial the import had only the names of the items, and that was enough to match four goals and three actors. Its own warning said that accepting the matches would overwrite the domain's texts.

---
# Domains: answer a domain's questions from a document
<!-- labels: enhancement, ai-assistants -->

## Summary

When a document is imported into a project that has open domain questions, propose an answer to each from what the document says. A question the document doesn't answer stays open, and that list is what the document leaves out.

## Work

- For each open domain question, the import proposes one of its answers and quotes the document, or says the document doesn't answer it.
- The review shows the proposed answers beside the candidates. Each can be accepted, changed or left.
- Accepting one answers the question as choosing it does now: its items are added and its follow-on questions are raised. The quote is kept as an argument on the answer.
- A follow-on question raised this way gets a proposed answer too, in the same review.
- An open-text question gets the document's words as its answer, to accept or change.
- Nothing is answered without a quote, and nothing is answered without a person accepting it.

## Acceptance criteria

- A question the document answers is proposed with the answer and the words it rests on.
- Accepting it adds what the answer adds, and raises its follow-on questions.
- A question the document doesn't answer stays open, and the review says the document is silent on it.
- No answer is proposed from something the document doesn't say.
- The review can be applied without deciding any proposed answer.

## Notes

Size 5. Needs the child before it. In the trial this was done by hand: the document answered four of seven questions, one of them only by implication, and left three.

---
# Domains: make or update a domain from a project
<!-- labels: enhancement -->

## Summary

A domain is written as a file, or edited by hand in the app. Nothing makes one from a project. Add that: a system administrator picks a project, and its items become the draft of a new domain, or are merged into the draft of a domain that exists. The draft goes through the editor's review and is published as the next version.

This is how a domain is kept current from documents and tickets. The knowledge is kept in a project, where the import, sources, review and approval already work. The domain is what other projects get from it.

## Today

- A domain is loaded from a file, or changed in the editor, which edits a draft of the file (#646).
- A draft is a domain file kept on the server. Publishing checks it and loads it as an uploaded file is loaded.
- `domain.xsd` reuses the entity elements of a project's export unchanged.
- `DomainExporter` writes a loaded domain as a file, and gives each item an id from its name, so two versions can be compared.

The parts are there. The step from a project's items to a draft is missing.

## Work

- Two actions for a system administrator, on a project they can read: **New domain from a project**, which asks for a key and a name, and **Update from a project**, in the editor of a domain that exists.
- **Taken:** goals with their relations and tags, actors, stakeholders without an account, stories, use cases with every scenario, glossary terms, and solution elements with their relationships.
- **Left:** users and teams, notes and issues, sources, baselines, reports and the project's settings. A stakeholder with an account is left out and listed, since a domain holds none.
- **Which items:** all of them, the approved ones (#501), or the ones with a chosen tag.
- **A new domain:** every item is a starter item. The administrator moves items under questions in the editor.
- **A domain that exists:** items are matched by name. A new item is added as a starter item. A changed item takes the project's text. An item the domain has and the project lacks is listed, and stays unless the administrator removes it. The questions, and which answer adds which item, are kept.
- **Review & publish** shows what the update changed, as it does for an edit by hand.
- `doc/guides/DOMAINS.md`: a section on making a domain from a project.

## Acceptance criteria

- A draft made from a project passes the editor's checks with no edit by hand.
- Publishing it, and adding the domain to an empty project, gives that project the same items, relations and links as the source project has, for the kinds taken.
- After an item's text changes in the project, **Update from a project** shows the change in the review, and publishing makes the next version.
- An item removed from the project is still in the domain until the administrator removes it.
- The domain's questions, and which answer adds which item, are the same after an update.
- Nothing of the project's users, notes, issues or sources is in the draft.
- Someone who isn't a system administrator, or can't read the project, is refused.

## Notes

Size 5. Mockups come before the code. It doesn't touch the import. It needs the copier fixes (child 1), or the round trip loses owners and scenarios. To settle at review: whether the CLI and MCP clients can start the draft, since the draft commands are the app's own today, and whether updating is its own ticket if it needs a screen of its own.

---
# Domain: Gated Content Site
<!-- labels: enhancement -->

## Summary

Ship a second domain: a starter for a site where some content needs an account. Its base set is the two sides of the gate: the anonymous visitor who wants to judge the content first, and the people who want registrations and protected content. Its questions settle how much is shown, who may see the rest, and what search engines read.

## Work

- Finish the draft in `doc/work/2.4/gated-content-site-domain.xml`: 29 goals, 4 actors, 3 stakeholders, 3 stories, 6 use cases and 7 questions.
- Fix what Requel's own checks found in its text: name the actor where it says "someone", and define the terms it uses (a gated item, restricted content).
- Give the goals that answers add their owners, and "Open a gated item" its three scenarios, once the copier fixes are in.
- Settle its names against Web Application: Visitor and Anonymous Visitor, and "Sign up" and "Register at the gate".
- Ship it in `domains/`, with a test that loads it and adds it to a project.
- `doc/guides/DOMAINS.md` names it under "Loading".

## Acceptance criteria

- The domain loads at startup and passes `requel domain validate`.
- A project that adds it and answers every question has no issue from the step checks, and no goal tagged `constraint` without an owner.
- A project with Web Application and this domain has one Registered User and one "Found through search engines".
- The content was reviewed in the ticket's plan, question by question.

## Notes

Size 3. Needs the copier fixes (child 1). The draft was tried on 2.3.0: it loads, and a project gets 24 items and 6 questions from it.

---
# Domain: Content Recommendations
<!-- labels: enhancement -->

## Summary

Ship a third domain: a starter for a product that recommends content to the people who use it. It covers what is recommended and to whom, what is never recommended, what a new user gets, what is said about why, and what happens when the recommendations can't be made.

## Work

- The base set: the goals every such product has (people find the next thing without searching, and nothing is recommended that they can't use), the actors (the user, and the recommendation service as a system) and the stakeholders (the product owner, the content owner, and whoever answers for privacy).
- The conflicts as goal relations: relevance against variety, personal against private, and promoted against trusted.
- Questions, each with the goals, stories and use cases its answers add:
  - What are recommendations based on: the profile, what the user did, both, or an editor's picks?
  - What is never recommended: what the user has finished, what has expired, what they may not use?
  - What does a user with no history get?
  - Is the reason for a recommendation shown?
  - Can staff feature an item, for whom, and for how long?
  - Can a paid placement be recommended, and how is it marked?
  - What does the page show when the recommendations can't be made?
  - Can a user dismiss a recommendation?
- Ship it in `domains/`, with a test that loads it and adds it to a project.

## Acceptance criteria

- The domain loads at startup and passes `requel domain validate`.
- Every constraint has an owner, and every use case's steps say who acts.
- It shares its names with Web Application and Gated Content Site where it means the same thing.
- The content was reviewed in the ticket's plan, question by question.
- It was tried on the evaluation documents of #710.

## Notes

Size 5. Needs the copier fixes (child 1). Gated Content Site covered about a sixth of the trial's document. Most of the rest was about recommendations, and that domain had nothing to say about it.

---
# Domains: suggest domains for a document or an idea
<!-- labels: enhancement, ai-assistants -->

## Summary

A new project starts from a document, from an idea or from a domain, and not from two of them. Let it start from a document or an idea together with the domains that fit, and have the import say which fit.

## Work

- Before it extracts, the import is given the name and the description of each loaded domain, and says which apply, quoting the document for each.
- The new project wizard shows the suggestions. The user ticks the ones to add, and can add others.
- The chosen domains are added before the extraction runs, so the import sees them.
- `StartDocumentImport` returns the suggestions to an MCP or CLI caller, which adds the ones it wants with `AddDomain`.
- A hidden domain is never suggested.

## Acceptance criteria

- A document about a site with accounts and content gets Web Application and Gated Content Site suggested, each with the words it rests on.
- No domain is added without the user choosing it.
- A document that fits no domain gets none suggested, and imports as it does today.
- A project can be created from a document and two domains in one pass of the wizard.

## Notes

Size 3. Needs "the import sees the project's domains". Mockups come before the code.
