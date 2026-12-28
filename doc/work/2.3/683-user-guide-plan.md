# #683 User guide for 2.3

https://github.com/rreganjr/Requel/issues/683

Branch `683-user-guide` from `release/2.3`, PR to `release/2.3`. **The PR stays open until 2.3.0 ships:** `pages.yml`
publishes `website/` as soon as it changes on `release/2.3`, and readers are on 2.2 until then.

## Summary

- The nine pages of `website/guide` are rewritten against the 2.3 app, and **Model** is a new page.
- `scripts/guide-screenshots.mjs` makes every picture, including the pages that need an AI model.
- `website/index.html` gets "What's new in 2.3".

## Decisions

The developer was away, so Claude made these. Each can be changed before the merge.

1. **The guide names no version.** It is headed "User guide", so a release no longer makes it wrong. The versions that
   stay are on the site's front page: the banner, and the "What's new" lists.
2. **The banner says 2.3.0 is out.** It is right only once 2.3.0 ships, and so is the merge.
3. **Domains and document import stay on the pages that had them** (Projects and AI review). Only the model gets a page.
4. **The screenshots use a stand-in for the AI model,** `scripts/guide-ai.mjs`, with fixed answers. Without it, the
   import review and the Consistency review have nothing to show. It runs on the computer that takes the pictures, and
   nothing is sent anywhere.
5. **The guide describes the pages, not every field.** The app explains its own fields. What isn't obvious on the page
   is in the guide: what a restore keeps, what Approve needs, what comes with a permission.

## What changed on each page

| Page | Main changes |
|---|---|
| `index.html` | The model is one of the concepts. New tile for it |
| `getting-started.html` | Sign-in and the forced password change. **My account** in place of Settings and Edit Account. The user page's three tabs, Organizations, tag categories |
| `projects.html` | The new project wizard, the overview, the three Traceability views, References, Baseline history with restore over the project and the history file, domains with previews, open-text questions and the editor |
| `requirements.html` | How an item's page works, once, for all of them. Related goals, linked scenarios, the use case reader, shared steps and copies, **Used in** and Replace for terms, links by key |
| `model.html` | New: elements and relationships, the four tabs, building a model, **Propose a model** |
| `stakeholders.html` | The two kinds, **Project access**, and which permission covers what beyond its row |
| `issues.html` | **Notes & issues**, discussions in the Open issues list, checks by the names the app uses, choosing checks for one run, Dictionary's two tabs |
| `ai-review.html` | **Review with AI** in the editor, Consistency review, reviewing an import one candidate at a time, the Assistants page |
| `reports.html` | **Run & download**, **Configure run**, editing a template |
| `integrations.html` | API access under My account, the CLI's baseline history and review commands |

## Steps

1. **Read each page of the app,** as an administrator and as a stakeholder who can only read, and write the pages from
   what is there.
2. **`scripts/guide-screenshots.mjs`:** the new pages. The app scrolls inside the window since 2.3, so a picture of a
   whole page needs a taller window. It sets up tokens, baselines, words and an import, and removes the highlight of
   what was clicked last.
3. **`scripts/guide-ai.mjs`:** the stand-in model.
4. **`website/index.html`:** What's new in 2.3, the banner, and the tiles.

## Checks

| Check | How |
|---|---|
| Every name in the guide is in the app | A script looked up each bold and italic name in the app's templates and the server's messages |
| Each instruction works | Followed in 2.3.0-dev with the sample project. What needs an AI model was followed with the stand-in, and what needs several people is covered by the Playwright spec of its ticket |
| The two views of the app | The pages were opened as `admin` and as a new stakeholder without permissions |
| Facts | A second reader compared every page with the code |
| Links, anchors, pictures and alt text | The same script: none broken, none missing, no picture unused |
| CLI commands | Each command on the API, MCP and CLI page was run |

## Before the merge

1. **On the last release candidate,** retake the pictures: start it as the script's header says, on an empty database,
   run the script, and commit what changed. A picture that looks different means the text needs a look too.
2. **Read "What's new in 2.3"** against the release notes.
3. **Merge with the 2.3.0 release,** not before.

## Found on the way

None of these is changed by this ticket. The guide describes what the app does today, so a fix also needs its sentence
changed.

- **An import can't update an item written in Requel.** It is shown as an update, and then fails (`ai-review.html`).
- **A new install has a second user, `project`, with a known password** that it never has to change
  (`getting-started.html`). The administrator's own password has to be changed at the first sign-in.
- **Deleting a use case deletes scenarios and steps that others use.** Only another use case's primary scenario is
  spared (`stakeholders.html`).
- **Lists, the overview, Open issues and an item's issues don't update by themselves** (`getting-started.html`,
  `issues.html`). The item's text and the counts in the sidebar do.
- **Only goals and the project can be tagged on their pages** (`requirements.html`). The API, MCP and the CLI can tag
  the other kinds.
- **A step has no Review with AI button,** though there is a definition for reviewing steps. The API, MCP and the CLI can
  ask for one.
- **The overview had two names.** #653 made it "Project overview" on every page.

## Out of scope

- The install guide and the other files in `doc/guides`.
- The look of the site.
