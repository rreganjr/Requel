# 2.3.0-rc1 test (#624)

## Summary

Tests the published image `rreganjr/requel:2.3.0-rc1`, never a local build. CI already covers each ticket's acceptance
criteria. This is for what CI can't show, and for a look at every ticket in the real app.

- **Part 1 comes first:** a new install, an upgrade from 2.2.0, files from 2.2.0, and the whole app at once.
- **Part 2** has one row for each ticket in 2.3.
- **Part 3** needs a person: a real AI model, and an opinion on how things look and read.
- **Result** is passed, failed or not tried. Not tried isn't passed. "Playwright" means that its tests of that ticket do
  what the row says, and passed against the image. Findings go in one ticket for this candidate.

| | Passed | Failed | Not tried |
|---|---|---|---|
| Part 1 | 8 | 4 | 0 |
| Part 2 | 41 | 1 | 0 |
| Part 3 | 0 | 0 | 6 |

## Findings

Tested on December 28, 2026. None of them comes from the upgrade.

| # | What happens | Since |
|---|---|---|
| 1 | An export leaves out answers of issues that have the same text, creator and second, as they do after an import or a restore. Importing that file, or restoring that baseline, loses them. *Before restore* is such a baseline | 2.2.0 or earlier |
| 2 | A project can't be imported when it and one of its new users belong to an organization the server doesn't have. The message blames the username | 2.2.0 or earlier |
| 3 | The results of a consistency review list an item twice when its own AI review raised the same issue | 2.3 |
| 4 | On a phone, **Import** on the Projects page runs off the screen | 2.2.0 or earlier |
| 5 | When a page loads, the first button or drop-down takes the focus, so the keyboard skips "Skip to content". Closing the appearance settings with Escape loses the focus | 2.2.0 or earlier |

## Setup

Three databases, each on its own MySQL 8.4 container or schema:

- **New:** empty, started with `2.3.0-rc1`.
- **Upgraded:** started with `2.2.0` and filled as below, then started with `2.3.0-rc1`.
- **Playwright:** empty, started with `2.3.0-rc1` and the `dev` profile, which only that suite needs.

What the 2.2.0 install gets before the upgrade: the sample project, a project from the Web Application domain with some
questions answered, a small model with a relationship, a tag, a discussion with a resolved issue, an approval, two
baselines, a report, a stakeholder without an account, a user with fewer permissions, and an API token.

## Part 1: what the tests can't show

| # | Try | Should happen | Result |
|---|---|---|---|
| 1.1 | Pull the image. Look at both platforms, and at the version the app and `requel-cli` give | `linux/amd64` and `linux/arm64` are there. Both say `2.3.0-rc1` | passed. `requel-cli --version`, `server-info` and the MCP server all say `2.3.0-rc1`, commit `231ab57`. `latest` is still 2.2.0 |
| 1.2 | New install: sign in as `admin`, then try `project`/`project` | `admin` has to choose a new password first. `project` is refused | passed |
| 1.3 | Upgrade the 2.2.0 database | V60 to V66 all succeed. No error in the log. Every item, link, issue, approval, baseline and report is still there, with the same count | passed. The only new row is the glossary link that V66 puts back |
| 1.4 | After the upgrade, sign in as each user, and use the old API token | `admin` as before. A `project` that still has its first password has to change it, and its token is refused until then. Other users notice nothing | passed. `project` could not have a token in 2.2.0, so only its password was tried |
| 1.5 | Export both projects from 2.2.0, and import the files into the new install | The same items, keys, links and issues. An actor is a person | **failed.** The project from the domain is refused with "The username conflicts with an existing User" (finding 2). With its organization made first, everything arrives but some answers of issues (finding 1) |
| 1.6 | Restore a baseline that 2.2.0 took, over its project | The project is as it was then. *Before restore* takes it back | **failed.** The restore is right, and keys stay. *Before restore* brings back 24 of the 34 answers of the domain's questions (finding 1) |
| 1.7 | Export from rc1, import it under another name, and compare the two | No difference but the name | **failed.** The items, links and keys are the same. Answers are missing (finding 1) |
| 1.8 | The whole Playwright suite against the image | No failure, no unexpected failed call | passed. 370 tests, none retried, no unexpected failed call, all six log counts 0. 19 min 25 s |
| 1.9 | Open every page, wide and narrow, in light and dark | Nothing is cut off or overlaps, and the browser's console has no error | **failed.** 109 pages in four views. On a phone, **Import** on the Projects page is cut off (finding 4). A page that loads puts the focus on a button (finding 5). Nothing else is cut off or overlaps. No message in the console on 41 pages. axe has one rule left, on the model tree: a false alarm about a comma |
| 1.10 | Take the user guide's screenshots against the image | The same as in #683, or #683 gets the new ones | passed. The 27 pictures match #683's but for dates and keys |
| 1.11 | The attached `requel-cli` jar, and an MCP client, against the server: read a project, make an item, run a report | Each works with a token, and is refused without the permission | passed. Also a baseline history export, a search, and a report to a file. Refused with a wrong token, and without the permission |
| 1.12 | After all of the above, look through the logs | No `Command execution failed`, `TransientObject`, `Lock wait timeout`, `Assistant run failed` or `Unable to locate parameter` | passed. All counts are 0 on the four installs |

## Part 2: the tickets

### The UI library, and the model and backend

| Ticket | Try | Should happen | Result |
|---|---|---|---|
| #606, #643 Angular 22 and Optimus UI | Menus, dialogs, tables, date and color pickers, icons, and the appearance settings | Each works with the mouse and the keyboard, in light and dark | passed. Playwright, the walk of 1.9, and the appearance settings by keyboard |
| #611 Actors that are systems | Set an actor to System, and draw a C4 view with it. Start a project from Web Application | It is drawn as an external system. The payment provider is one from the start | passed. The provider comes with the answer that adds it, not with the base set |
| #613 Merge all steps | A scenario where one actor does three steps in a row. Choose **Merge all** on the issue | One step is left, and the check raises nothing. After an edit in between, it is refused and changes nothing | passed |
| #610 Restore over a project | Change a project, then restore a baseline over it, with none and with all of the five parts ticked | Only the ticked settings change. A *Before restore* baseline was taken. You still have access | passed. The two settings that were changed and the permission followed the ticks. Undoing is finding 1 |
| #649 Baseline history as a file | Export the history, and import it into a copy of the project on the other install. Import it again | The same list, with names, reasons and dates. The second import adds nothing | passed. Into the new install, from the upgraded one |
| #648 Links that last | Copy the address of an item, a stakeholder and a report. Rename them, and restore a baseline. Open an old address with a number | Every address still opens. An unknown key shows the not-found page | passed. After restoring a baseline from before 2.3, reports get new keys, and so do stakeholders when they are restored: that file has none, as the plan says |
| #659 Saves while checks run | Create an item, and rename and delete it at once, several times | No "out of date" message | passed. 8 goals |

### Finding your way

| Ticket | Try | Should happen | Result |
|---|---|---|---|
| #615 Project overview | Open a project as its owner, and as someone who can only read | Counts, needs attention, review status, coverage, tools. The reader sees no action they can't use | passed. Playwright |
| #632 Lists and search | Filter a list, open an item, and go back. Search the project from the header | The filter, sort and page are still there. Matches come in groups with the word marked | passed. Playwright |
| #617 Traceability | Coverage, **View gaps**, Goal links, the matrix | The counts match the overview's. Gaps opens filtered. A goal can be picked with a link | passed. Playwright |
| #622 Open issues | Open an issue in the list, answer it, and act on several at once | The discussion opens under its row. The ticked rows stay ticked | passed. Playwright |
| #678 Sidebar projects | Set the maximum to 2, and hide inactive projects | Two are listed, with **Show all**. A project someone changes moves up | passed. Playwright |

### Making a project

| Ticket | Try | Should happen | Result |
|---|---|---|---|
| #619 New project and import | Each of the four starting points, with a document and an idea (stand-in model). Apply part of a review, and come back for the rest | One project each. What wasn't applied is still there | passed. The idea and the document with the stand-in model, the rest in Playwright |
| #644 Domains and their updates | Preview Web Application from the catalog, the wizard and Project tools. Update a project that has an older version | The same preview in all three. The update adds what is new and doubles nothing | passed. Playwright, and an update from version 1 to 2 |
| #645 More kinds of item in domains | Load a domain with a system, a relationship and a stakeholder without an account, and add it to a project | All three are added. The stakeholder has no user | passed. They also survive an export and import |
| #646 Write domains in the app | Edit a domain in a draft, add a question with follow-ups, and publish | A new version. Projects that have the old one are offered the update | passed. Playwright |
| #647 Open-text questions | Answer one that names a stakeholder, both ways. Export and import the project | The answer stays with its question. The stakeholder is added only when asked. Both survive the import | passed |
| #637 Domains (epic) | The four tickets above, one after the other in one project | They work together | passed |

### The item pages

| Ticket | Try | Should happen | Result |
|---|---|---|---|
| #625 Use case | Read a use case with three scenarios, in **Steps** and **Diagram**. Edit a step, and save and return | Back at the same scenario and step. The diagram shows the change | passed. Playwright |
| #626 Story | Write a story of several paragraphs. Link a goal and a scenario | The breaks stay. The links and counts are right, and the scenario is a criterion in the report | passed. Playwright |
| #627 Goal | Add related goals, and look at them as a list and as a graph, one to three deep | The names of the relations read right from both sides | passed. Playwright |
| #628 Scenarios and steps | Reuse a step in two scenarios. Edit the shared step, reorder from a page opened before that, and use a copy | The edit is in both. The old page doesn't undo it. The copy is on its own | passed. Playwright |
| #630 Actor | An actor that is primary in one use case, additional in another, and in a story | The counts match. Taking away the additional link leaves the primary | passed. Playwright |
| #631 Stakeholder | Add one with an account and one without. Change permissions with a filter on | Only the changed ones are saved. Hidden ones stay | passed. Playwright |
| #660 Live stakeholder page | Two browsers on one stakeholder. Save in one | The other shows it, or says so when it has unsaved changes | passed. Playwright |
| #633 Glossary | A term with two alternates, used in several items. Preview and run **Replace**. Rename the term | The preview lists what changes. The old name becomes an alternate | passed. Playwright |
| #621 Model | Pick things in the diagram and in the tree, add and move an element, and look at **Findings** | The two selections agree. Exports download | passed. Playwright |
| #640 References | A source with items made from it and items that cite it. Compare two sources | Each item is listed once with all its sections. The page says which source to follow | passed. Playwright |

### Checks, reports and history

| Ticket | Try | Should happen | Result |
|---|---|---|---|
| #634 Dictionary | Accept a word, ignore a finding, and stop ignoring it | The word isn't flagged again. The finding comes back | passed. Playwright |
| #635 Baseline history | Take, name, compare and delete baselines | Newest first, by month, with the reason. Two baselines are compared in the direction shown | passed. Playwright |
| #636 Reports | **Run & download** on each report. **Configure run** on Gherkin with a tag | Each file opens and has the right name. A run with a wrong tag says what is wrong | passed. All ten reports of the sample project. A tag that nothing has isn't an error: the file has the project and no feature in it |
| #638 Assistants | Rerun with only some checks. Change an AI definition for a project, and take it back | Only those ran, and the settings stay. The page says which definition applies | passed. Playwright |
| #639 Consistency review | Scan the wording of the project, of a goal and of a use case. **Review with AI** with the stand-in model | The scope lists what is compared. An issue about two items is listed once | **failed.** An issue that an item's own AI review and the consistency review share is there once, but lists that item twice (finding 3). The rest passed |

### Accounts

| Ticket | Try | Should happen | Result |
|---|---|---|---|
| #641 Admin and My account | Users, tags, organizations, maintenance, preferences, API access, as an administrator and as someone else | Each saves. The other user can't reach Admin | passed. Playwright |
| #642 Sign-in | A wrong password, a required change, and a change by choice. On a phone's width too | One clear message, and the user name stays. The rest of the app is closed until a required change is done | passed. Playwright |

### Fixes and cleanup

| Ticket | Try | Should happen | Result |
|---|---|---|---|
| #688 Glossary links after an import | Part of 1.5 and 1.7: count the links of use cases, scenarios and steps | The same before and after | passed. 18 links before and after, and each term has the same items |
| #655 Text styles | Part of 1.9 | One size for each kind of text | passed |
| #653 Glossary links, tests | Two parts of a model with the same name, a relationship and an actor, all using one term. Check the project again | The term is linked to all of them, and no check fails. V66 brings back links in the upgraded database | passed. In 2.2.0 a term was missing one of four elements, and V66 brought it back |
| #701 Use case delete, `project` user | Delete a use case that shares a step and a scenario with another. For the user, 1.2 and 1.4 | The other use case still has both | passed |
| #694 `CLAUDE.md` by area | Nothing to see in the app. `scripts/check-doc-links.sh` | Passes | passed |
| #695 Faster CI | Nothing to see in the app. The run on the version commit | Green, in under 30 minutes | passed. Green on the version commit. The ticket's own PR took 23 min 22 s |
| #683 User guide | Its PR stays open until 2.3.0. Follow three of its pages word for word on this image | Every name and step is right | passed. Getting started, Issues and discussion, AI review |

## Part 3: needs a person

| # | Try | Result |
|---|---|---|
| 3.1 | With a real model: import a document, start from an idea, and propose a model. Is what it finds useful, and is the evidence right? | not tried |
| 3.2 | With a real model: **Review with AI** on a goal and a use case, and a consistency review. Are the findings worth reading? | not tried |
| 3.3 | Make a small project from nothing, as a new user would, with only the guide. Where do you hesitate? | not tried |
| 3.4 | Open one of your own projects after the upgrade, and use it for ten minutes | not tried |
| 3.5 | Light and dark, on a phone and on a wide screen. Does anything look wrong? | not tried |
| 3.6 | Import the ReqIF file into the tool you use, if you use one | not tried |
