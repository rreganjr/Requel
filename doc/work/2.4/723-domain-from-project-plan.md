# #723 Domains: make or update a domain from a project: plan

- **Issue:** https://github.com/rreganjr/Requel/issues/723
- **Branch:** `723-domain-from-project`, from `release/2.4` at 549ae62d
- **Epic:** #719. Builds on #720 (the copier's links and a use case's other scenarios), which was read on
  its branch at 42a88e30.
- **Mockups:** [723-mockups/index.html](723-mockups/index.html). Open it in a browser.
- **State:** a plan and mockups. No code is written. Ron looks at the mockups first.

## Summary

A system administrator picks a project, and its items become the draft of a new domain, or are merged into
the draft of a domain that exists. The draft then goes through the editor and **Review & publish**, which
exist.

- **Two pages are new:** one that starts a domain, and one that compares a project with a domain's draft.
  Both show what would happen before anything is written.
- **A new domain is an update of an empty one.** There is one way to read a project, one merge and one
  comparison.
- **The step that is missing is bigger than the issue says.** A draft can't exist today for a domain that
  isn't loaded, and a term's synonym is lost when a domain is added to a project.
- **No migration, and no change to `domain.xsd` or `project.xsd`.**
- **Three things are for Ron before the code:** the mockups, the size, and whether an update also takes links
  away. See "For Ron to decide before the code".

Every statement about the code is marked **Traced** (read in the code) or **Assumed** (nobody checked it).
Nothing about the code is Verified: none of it was run. The mockups are: each was rendered from its file at
1440 and 390 pixels wide, with no sideways scrolling and nothing loaded from outside, and looked at.

## Review of the issue against the code

### What holds

- **`DomainExporter` can write a project.** (Traced) It marshals each entity with the project export's own
  classes, drops what a domain doesn't have (key, creator, review status, approval, annotations), and gives
  each item an id from its name. All it reads from a domain (terms, goals, actors, stories, scenarios, use
  cases, stakeholders, solution elements, relationships) is on `ProjectOrDomain`. `TagExportProvider` takes
  either. Only the signature and the questions are about a domain.
- **Nothing of sources, users or notes is in an entity's export** once the exporter has cleaned it. (Traced)
  Sources and users are written at the project's level, which isn't read. A test still has to prove it.
- **The draft, its two guards, the checks and the review** (#646) fit an update as they are. (Traced)
- **Approvals** (#501): goals, stories, use cases, scenarios, actors, terms, solution elements and
  relationships can be approved. `isChangedSinceApproval()` says when the text isn't the approved one. (Traced)

### What has drifted, or isn't there

1. **A draft needs a loaded domain.** (Traced) `DomainDraftsImpl` starts every call by finding the domain,
   and `DomainDraftQueryService.check` answers 404 without one. `publish` accepts only the outcome
   `REPLACED`. So the draft of a new domain is new work. The table allows it: `domain_key` has no foreign
   key, and `base_version` can be 0.
2. **Nobody would find such a draft.** (Traced) `GET /api/domains` lists loaded domains only.
3. **A synonym is lost when a domain is added to a project.** (Traced, in #720's version too)
   `DomainBundleCopier.term()` sets a term's name and text and never its canonical term, though the file can
   say it (`canonicalTerm`) and the command can set it. Acceptance criterion 2 fails for it. It is a fault
   today for every domain file with a synonym. The domain that ships has none.
4. **The editor's model doesn't know a step's or a scenario's type** (precondition, alternative, exception...).
   (Traced) `DomainDocument` keeps the type of a step it has, and writes `Primary` for one it gets from
   `DomainContent`. So a merge can't go through `DomainContent`, and the review can't see a change of type.
5. **The checker is stricter than a project in one place.** (Traced) A step that names an actor needs that
   actor on the use case. A project only raises an issue for it. Criterion 1 fails for such a project unless
   the draft is made to fit.
6. **A project's administrator who can't read it doesn't exist.** (Traced) `ProjectReadAccess.canRead` lets a
   system administrator read every project. Criterion 7's second half can't happen through the app today. The
   check is made anyway, so that it holds if that rule changes.
7. **Glossary terms can't have a tag**, and **a stakeholder without an account can't be approved.** (Traced)
   Each filter needs a rule for the kind it can't see.
8. **The review says which fields changed, not how.** (Traced) "Changed: description." is enough for an edit
   that somebody just made by hand. It isn't for a text that comes from elsewhere. The new comparison shows
   both texts.
9. **Any word can be a domain's key.** (Traced) `/domains/new` would hide the domain with the key `new`.

### The checks, one by one

What criterion 1 depends on. Each rule of `DomainFileChecker` and `DomainContentCheck`, and why a draft made
from a project passes it.

| Rule | A project | The draft |
|---|---|---|
| A name for every item, unique in its type; steps and scenarios count as one type | The same unique names in the database (Traced) | Nothing to do |
| A use case has a primary actor | `primary_actor_id` is `NOT NULL` (Traced) | It is always brought along |
| Each scenario a use case lists is in the file (#720) | | They are always brought along |
| A step that names an actor: the use case has that actor | Only an issue | The actor is added to the use case, and listed under **Changed to fit** |
| A step whose role is "named" says which actor | Deleting an actor clears the role (Traced) | A role with no actor is dropped |
| A solution element sits where its kind may, and has a name of its own there | The same rules in the commands (Traced for the kinds, Assumed for the rest) | Its parents are brought along |
| A relationship has two ends in the file, one per direction, not two actors, not inside each other | The same rules in the command (Traced) | One with a missing end is left out, and listed |
| A starter relationship's end isn't only added by an answer | | Left out, and listed (updates only) |
| Ids of questions and answers fit their column | | Not touched |

## What is built

### The two pages

| Action | Where it starts | Page | Mockups |
|---|---|---|---|
| New domain from a project | **Project tools** on the project overview (the project is filled in); **Domains** | `/new-domain?project=` | 01 to 09 |
| Update from a project | The editor's header, beside Preview and Save draft | `/domains/:key/edit/project` | 10 to 17 |

- Only a system administrator sees them. The routes have `adminGuard`.
- Each asks for the project and **which items**: all, approved, or with a tag that the project uses. Changing
  one reads the result again.
- **Create draft** and **Update draft** save the draft and open the editor at Starter items, with a line that
  says what was done.
- The update page is a child of the editor's shell. Unsaved edits are saved first, as Preview does.

### Which items are taken

| Kind | All | Approved | With a tag |
|---|---|---|---|
| Goal, actor, story, use case, scenario, solution element, relationship | Every one | Approved, and not changed since | Has the tag |
| Glossary term | Every one | Approved, and not changed since | Used by a taken item (`glossaryTermRef`), and the term that one of those is a synonym of, or the reverse |
| Stakeholder without an account | Every one | Has a goal that is taken | Has the tag |
| Stakeholder with an account | Left out, listed | Left out, listed | Left out, listed if it has the tag |

**Brought along**, and listed with the reason, when the choice doesn't include them:

- a use case: its primary actor, and all its scenarios
- a scenario: its steps, the scenarios it runs as steps, the actors that its steps name
- a story: its primary actor
- a solution element: its parents

Anything else that a taken item is linked to isn't brought. The link is left out of a new domain.

**Left out**, and listed: a stakeholder with an account, an item that changed since it was approved, a
relationship without both ends. Items that only don't match the choice are counted, not listed.

**Never taken:** users and teams, notes and issues, sources, baselines, reports, settings, the project's own
tags and dictionary, its description.

### How an update merges

The project side is always the taken items. The domain side is the draft, or the published version when there
is no draft.

**Matching.** By type and name, ignoring case and spaces, as the copier matches. A solution element by its path
of names. A relationship by its two ends. A step by its name in its scenario. A matched item keeps its id, so
the answers that add it still do.

| Case | What happens |
|---|---|
| In both, and the same | Nothing |
| In both, text or another field differs | The project's value. A value that is blank in the project changes nothing. |
| In both, tags differ | The project's tags. No tags in the project changes nothing. |
| In both, a scenario's steps differ | The project's steps, in its order, with their types, roles and actors |
| A link between two taken items (goals, actors, stories, scenarios, goal relations, a synonym, a relationship's use cases) | As the project has it: added or taken away |
| A link with an end that isn't taken | As the domain has it |
| Only in the project | New: a starter item, with an id from its name |
| New, and it would bring something that only an answer adds today | A starter item, with a warning that names the answer |
| New relationship with an end that only an answer adds | Left out, and listed. The checks refuse it as a starter item, and putting it in the answer would change what the answer adds. |
| In the domain and the project, but not taken | Unchanged. The comparison says "not approved" or "doesn't have the tag", and offers no removal. |
| Only in the domain | Listed. It stays unless its box is ticked. |
| Ticked | It goes, with the elements inside it and the relationships that join it, as in the editor. An answer that added it no longer does. |
| Questions, answers, and which answer adds what | Unchanged, but for what was ticked |
| The domain's name, description and key | Unchanged |

A renamed item can't be told from a new one and a missing one. The page says so.

### Contracts

**Reading what would happen**

`GET /api/projects/{project}/as-domain?items=ALL|APPROVED|TAGGED&tag=<token>&domain=<key>`

Without `domain` it compares with an empty domain. 403 for anyone but a system administrator and for a project
that can't be read, 404 for an unknown project or domain, 400 for `TAGGED` without a tag.

`DomainFromProjectDto`:

| Field | Is |
|---|---|
| `choices` | How many items there are, how many are approved as they read now, and each tag in use with its count |
| `domain` | Key, name, the draft's `revision`, `baseVersion`, `nextVersion`; null for a new domain |
| `added` | Type, name, text, and `brings`: each item that only an answer adds today, with the answer and its question |
| `changed` | Id, type, name, and for each field the value now and the project's |
| `missing` | Id, type, name, where it is (starter, or which answers add it), and the ids that go with it |
| `notTaken` | In both, but not chosen: type, name, reason |
| `broughtAlong`, `leftOut`, `fitted` | Type, name, a reason code, and the other item that the reason names |
| `notChosen`, `same` | Counts |

`GET /api/domain-drafts`: the drafts that have no published version, for the cards on the Domains page. Key,
name, description, counts, updated at and by. 403 for anyone but a system administrator. `GET /api/domains`
stays as it is, since the CLI and MCP read it.

**Commands.** Both need `SystemAdminUserRole`, as the other draft commands do, and check
`ProjectReadAccess.canRead` inside. Their audit entry holds the key, the revision and the project's name. They are on
the gateway's `DENIED` list.

| Command | Input | Gives |
|---|---|---|
| `CreateDomainDraftFromProject` | `domainKey`, `name`, `projectName`, `items`, `tag` | The draft, and how many items were taken and left out |
| `UpdateDomainDraftFromProject` | `domainKey`, `revision`, `baseVersion`, `projectName`, `items`, `tag`, `remove` (item ids) | The draft, and how many were added, changed and removed |

- A bad key or name, a key that a domain or a draft has, and a name that another domain has are refused at
  the field (`domainKey`, `name`), so that the form shows them there.
- `revision` and `baseVersion` work as in `SaveDomainDraft`: 409 `STALE_VERSION` or `DOMAIN_DRAFT_OUTDATED`.
- An id in `remove` that the project has is refused. Nothing else of the preview is sent back: a project
  that changed between the two only changes what the draft holds, and the review shows that.

**Changed**

- `DomainDrafts`: `create(key, document, by)`, `replace(key, revision, baseVersion, change, by)` and
  `unpublished()`. `Draft.loadedVersion` is 0 when no version is published. `publish` then takes `LOADED`.
- `DomainDraftQueryService`: a draft is enough; the domain need not be loaded.
- `DomainContent.Step` and `Item` get a nullable `scenarioType`. Null keeps what the document has, so the
  editor, which doesn't send it, loses nothing. `DomainChanges` compares it.
- `DomainBundleCopier.term()` copies the canonical term, and #720's pass for a later version links it.

**Where the code goes**

- `domain-format`: `DomainMerge`, on `DomainDocument`'s elements, so that what `DomainContent` doesn't know
  survives. No database and no Spring, so every merge rule has a plain unit test.
- `project-jpa`, `impl/domain`: `ProjectSelection` (what is taken and why not), and `DomainExporter` for a
  project with a selection.
- `service-impl`, `service/domain`: the query, the two commands, the DTOs.
- `requel-angular`, `features/domains/from-project/`: one component for the project and the choice, one for
  the lists, and a page for each action.

### Someone loads the same key meanwhile

A file is loaded with `LoadDomain` under the key of a draft that has no version. The draft's base is 0 and the
loaded version isn't, so publishing is refused with `DOMAIN_DRAFT_OUTDATED`. The editor's notice offers what
it does today: start again from the loaded version, or keep the draft as the next one. (Traced)

## Steps

1. The synonym in the copier: a failing test, then the fix. It stands alone.
2. `scenarioType` in `DomainContent` and `DomainChanges`.
3. A draft without a published version: `DomainDraftsImpl`, the queries, the editor's texts, `GET /api/domain-drafts`.
4. `ProjectSelection` and the exporter for a project.
5. The preview and `CreateDomainDraftFromProject`.
6. The page for a new domain, its two entries, the card on the Domains page.
7. `DomainMerge`.
8. `UpdateDomainDraftFromProject`, and the preview against a draft.
9. The page for an update, and the editor's button.
10. Docs: `DOMAINS.md` (a section on making a domain from a project; a draft with no version; the draft
    commands), `AUTH_ARCH.md` (the new endpoints and commands). Playwright. Gates. A review file: the change
    touches the import and export format's classes and adds commands for one role.

Steps 1 to 6 are usable without 7 to 9.

## Test plan

| Test | Covers |
|---|---|
| `DomainMergeTest` (new, `domain-format`) | Every row of the merge table; ids kept; a second run with the same project changes nothing |
| `DomainContentTest`, `DomainChangesTest` | `scenarioType`: null keeps it, and a change of it shows as "steps" |
| `ProjectSelectionTest` (new, `project-jpa`) | The three choices, what is brought along, what is left out and why |
| `DomainFromProjectIT` (new, `requel-app`) | The preview and both commands. A project with every kind: create, no problems, publish, add to an empty project, and **the two projects' exports compare equal**, apart from keys, creators, dates, approvals and which item uses which term (Decided, 14). An update, a removal, the questions before and after |
| The same on MySQL | `base_version` 0, the unique key under two requests at once |
| `DomainFromProjectIT`, privacy | The draft's XML has none of the planted user names, note and issue texts and source locations |
| `DomainFromProjectIT`, authorization | A project's stakeholder who isn't a system administrator, and someone with no role: 403 on both endpoints and both commands. The gateway refuses both commands |
| A unit test of the command | A project that can't be read is refused, with the read check made to say no |
| `DomainDraftIT` | A draft with no version: read, save, preview, review, publish as version 1, discard; a file loaded under its key meanwhile |
| `DomainLinksIT` (#720) | A synonym in the base set, one that an answer adds, and a later version |
| Angular specs, with axe | Both pages: each choice, each empty state, the field errors, ticking and what goes with it, 409, a failed read, focus after **Compare again** |
| Playwright `domain-from-project-723.e2e.ts` (new) | Project tools, new domain, publish, change the project, update, review, publish. Nobody but an administrator sees the entries. Narrow width |
| Playwright `domain-editor-646`, `domains-514` | The editor's header and the Domains page, where they changed |

## Acceptance criteria

Nothing is built, so the mark is for what the plan rests on.

| # | Criterion | How | Test | Mark |
|---|---|---|---|---|
| 1 | A draft made from a project passes the editor's checks with no edit by hand | The table of checks above: bring along, fit, leave out | `DomainFromProjectIT`, over a project that breaks the named-actor rule | Traced, but for one rule on solution elements |
| 2 | Published and added to an empty project, the same items, relations and links | The exporter writes them. #720 and step 1 copy them | `DomainFromProjectIT`: both projects' exports compare equal, with the exceptions named in the test plan | Traced, **but for one link**: which item uses which term isn't copied (Decided, 14). That nothing else is lost is Assumed until the test runs |
| 3 | A changed text shows in the review, and publishing makes the next version | The merge, then the review that exists | `DomainFromProjectIT`, Playwright | Traced |
| 4 | An item removed from the project stays until the administrator removes it | `missing`, unticked; `remove` | `DomainMergeTest`, `DomainFromProjectIT` | Traced |
| 5 | The questions, and which answer adds which item, are the same after an update | Questions aren't read from the project, and matched items keep their ids | `DomainMergeTest`, `DomainFromProjectIT` | Traced |
| 6 | Nothing of users, notes, issues or sources is in the draft | The exporter's cleaning; stakeholders with accounts are skipped | `DomainFromProjectIT`, privacy | Traced |
| 7 | Someone who isn't a system administrator, or can't read the project, is refused | The role on the command and the query; `canRead` inside | `DomainFromProjectIT`, and a unit test for the second half | Traced. The second half can't happen in the app today |

## For Ron to decide before the code

1. **Are these the screens?** The mockups show every state. Three things are worth a look: the comparison with
   both texts (11), where **Update from a project** sits in the editor (10), and a draft with no version as a
   card on the Domains page (02). **Recommended:** as drawn.
2. **Is it still 5 points?** The issue says "the parts are there". Drafts without a version, the synonym,
   the step types and two pages weren't counted. **Recommended:** 8 points, one ticket. To split instead, cut
   after step 6: "make a domain from a project" (5) and "update a domain from a project" (5).
3. **May an update take away a link or a tag that the domain has and the project doesn't?** The issue speaks of
   an item's text only. **Recommended:** yes, when both items are taken. The project is where the knowledge is
   kept (#719), and otherwise a link that was taken out there stays in the domain for good. The comparison
   and the review show each one. If no: the merge only adds links and tags, and the mockups don't change.

## Decided without Ron

1. **Can the CLI and MCP clients start the draft?** No, not in this ticket. They can't read, edit or publish a
   draft: the gateway's policy says an outside client writes the whole file and loads it. Starting one is
   half a tool there. If yes: both commands move to `ALLOWED`, a `requel domain from-project` and a note in
   `AUTH_ARCH.md`, and a person still publishes in the app. Nothing here stands in the way.
2. **Is updating its own ticket?** No. It shares the reading, the choice, the lists and the page with the new
   domain, and the epic's reason for the ticket is a domain that is kept current. If yes: see question 2.
3. **Does an item that changed since its approval count as approved?** No. It is left out and listed. The text
   that was approved isn't kept, so the domain would get one that nobody approved. If yes: one condition in
   `ProjectSelection`, and the list loses those lines.
4. **What comes along with approved or tagged items?** What they can't do without, listed with the reason. The
   other way is to leave out a use case because its actor isn't approved, which drops more than it protects.
   If not: they are left out and listed instead.
5. **Stakeholders under "approved", and terms under "with a tag"?** They follow the items that use them, since
   they can't be approved or tagged themselves. If not: none are taken.
6. **A blank value in the project** keeps the domain's. A project that was started from the domain and then
   emptied a text by mistake would otherwise empty the domain's. If not: blank wins, and the comparison shows it.
7. **A new item that brings something only an answer adds** is a starter item, as the issue says, with a
   warning. If it should go to that answer: the merge puts it there, and criterion 5 needs new words.
8. **No choice for each changed item.** All taken items are updated. One that should keep the domain's text is
   edited in the draft. If wanted: a box on each changed row, and `keep` beside `remove`.
9. **A named actor is added to the use case** rather than reported as something to fix. Criterion 1 asks for no
   edit by hand. The project isn't changed, and keeps its issue.
10. **The synonym is fixed here**, as the first step, because criterion 2 needs it. If Ron wants it as its own
    bug: step 1 is that ticket.
11. **The project isn't remembered.** Each update asks which one. Remembering it needs a column, or a line in
    the domain's file. If wanted: an additive migration, and the select starts at it.
12. **The address is `/new-domain`**, since every word under `/domains/` can be a domain's key.
13. **The new domain's description is left blank.** A project's describes the project, and can name a customer.
    If not: it is filled in, and the administrator edits it.
14. **Which item uses which term** (`glossaryTermRef`) isn't carried into the new project. The domain's file has
    it, and the copier has never copied it. The wording check finds these links from the text. Read strictly,
    criterion 2's "links" includes them. If Ron reads it so: the copier links them too, in step 1, with a test
    beside the synonym's.

## Out of scope

- Editing a domain's questions from a project (#719 says so).
- Picking single items. The choice is all, approved or a tag; the editor does the rest.
- Recognizing a renamed item.
- Updating on a schedule, or telling an administrator that a project has moved on.
- Showing both texts on **Review & publish**.
- Which item uses which term (Decided, 14). The copier doesn't copy it (Traced). The wording check can find it
  again when it runs on the project (Traced), and that it finds every one is Assumed.
- `domain.xsd`, `project.xsd`, a migration, the CLI and the MCP server.

## Risks

- **An update can put a project's narrow wording over a domain's general one.** That is what the ticket asks
  for. The comparison shows both texts before, and the published version stays until someone publishes.
- **Merging on elements is the hard part.** `DomainMerge` is a plain class with a test for each row, and the
  second run that changes nothing is the check that it is complete.
- **A merge can leave a draft with a problem**, such as a plain step with the name of a scenario that only
  the domain has. The draft is saved, and the editor and the review say what to fix, as for any draft.
- **A removal can empty an answer**, or change one that projects are still asked about. The comparison says
  which answer adds the item, and the review's existing decision covers the open questions.
- **Size.** A draft of a big project isn't limited as an upload is (5 MB, Traced), and each preview writes
  the whole project to XML. Measure it with the largest test project.
- **The Domains page's list changes for administrators.** Specs that count cards need the new kind in mind.
- **#724 and #725 change `DOMAINS.md` too.** They go one after the other, in the release plan's lane B.

## Line for the user guide ticket

"A system administrator can make a domain from a project, under Project tools or on the Domains page: all its
items, the approved ones, or those with a tag. Later, **Update from a project** in the domain's editor shows
what the project would change before the draft is saved."
