# #655 Make headings, labels and body text consistent, and correct the design guide

https://github.com/rreganjr/Requel/issues/655

Branch `655-consistent-text-styles` from `release/2.3`, PR to `release/2.3`. Frontend and docs only: no
`modules/**` change and no migration. Every redesign it waits for is merged. Size 8, up from 5, because
decision 3 takes the copied styles from about 100 components to about 135.

## Summary

Each kind of text gets one size and weight from one shared class. Styles that components copy, both how
things look and how they are laid out, move to `styles.scss`. Two tests keep it that way. The design guide is
corrected to match the app.

## Decided at review (December 27, 2026)

1. **The large page title goes on every page.** Projects, the dashboard, the project and report editors,
   baseline compare and the New item forms get it. The sign-in card is the one exception.
2. **Sidebar links and project names are both 12.25px.** They are 13px and 10.5px now.
3. **Repeated layout moves too,** not only repeated looks: rows, stacks, list resets, full-height hosts.

## What the review found

Measured on `b0d8a7d0`, with the app running, on 86 page views at 1440px.

- **The ticket's counts have moved.** 170 of 176 components carry styles. 94 font sizes use a token and 55
  are typed by hand, 25 of those on icons.
- **Page titles have three sizes:** 51.8px on 79 views, 21px on 5, and 31.5px on the 2 sign-in pages.
- **Headings are mostly on two sizes already,** 21.7px and 16.8px. The rest are 15.75px
  (`rq-section-title`), 14px and 12.25px.
- **Helper text has two greys,** `--p-text-secondary-color` in most places and the lighter
  `--rq-text-muted-color` in `rq-helper`, `rq-caption` and `app-field`.
- **The title's letter spacing isn't what it says.** `rq-display` sets `-0.04em` on the wrapper, where an em is
  14px, so the title gets -0.56px and everything else in the wrapper has to reset it.
- **The page numbers in the open issues list are 13.33px,** the browser's own button size.
- **A page can get round the size tokens** by setting one to a typed value, as `auth-page.ts` does.
- **The UI review walk skips about 20 routes,** including Model, Traceability, Baselines, Domains, Search and
  Steps. It doesn't visit the New item forms either.
- **The design guide names 18 `--rq-*` tokens that don't exist,** and describes search markup and
  sidebar badges the app doesn't have.

## Contract: the text styles

| Kind | Size / weight | Class | Where |
|---|---|---|---|
| Page title | 28 to 51.8px by width / 700 | `rq-page-title` | The `h1`, from `app-page-header` |
| Section heading | 21.7px / 700 | `rq-heading` | A section of the page, and a panel's `rq-panel-head` |
| Sub-heading | 16.8px / 700 | `rq-subheading` | Inside a panel, card or strip, and in an `rq-form-head` |
| Item name | 14px / 600 | `rq-item-name` | What a row, card or choice is called. `rq-item-link` when it is a link |
| Body | 14px / 400 | none, inherited | |
| Quiet body | 14px / 400, grey | `rq-quiet` | Body text that matters less |
| Label | 12.25px / 600 | `rq-label` | Field labels and legends |
| Helper text | 12.25px / 400, grey | `rq-helper` | Hints, notes, facts under a name, the sidebar's links and projects |
| Table text | 14px / 400, header 600 | none, from the preset | |
| Small print | 10.5px / 500 | `rq-caption` | Tags, chips, keys, "saved by" lines |

- `rq-section-title` and `rq-display` go away. Everything that uses `rq-section-title` is inside a card or panel
  and becomes `rq-subheading`, except the title of the wizard with its steps along the top, which is already
  21.7px and becomes `rq-heading`. The line of text under a title, `rq-display-text`, becomes `rq-lead`.
- The title's letter spacing moves to the `h1` as `-0.04rem`, which looks the same as now.
- There is one grey: `--rq-text-muted-color` becomes `--p-text-secondary-color`, which has the better contrast.
- Icons get tokens: `--rq-icon-xs` 0.75em, `--rq-icon-sm` 0.85em, `--rq-icon-lg` 1.25rem, `--rq-icon-xl` 1.75rem.

**Exceptions, listed in the guide with their reasons:**

| What | Why |
|---|---|
| The sign-in card's title, 31.5px (28px when narrow) | It is in a narrow card. It gets its own token |
| REQUEL in the header bar, 17.5px | The product's name, not a heading. The sign-in bar's 15.75px changes to match |
| `rq-prose`, 14.9px | An item's own text, meant to be read at length |
| The C4 diagram, 12 to 15px | Mermaid measures labels before the drawing is on the page |

## Contract: the shared styles

Shared classes in `styles.scss`, used in templates. A component's own rule still wins over them, so one page can
adjust a class.

| Class | For | Components that copy it now |
|---|---|---|
| `rq-row`, `rq-row-wrap`, `rq-wrap` | Things side by side, centered, the same when they wrap, and wrapping without centering | about 105 |
| `rq-between`, `rq-end` | A row pushed apart, or to its end | 46, 15 |
| `rq-stack` | Things one under the other | about 30 |
| `rq-gap-1`, `-3`, `-4`, `-6` | A gap other than the usual `--rq-space-2` | |
| `rq-plain-list` | A list with no bullets, margin or padding | 40 |
| `rq-fill` | A host that fills the height it is given | 22 |
| `rq-quiet`, `rq-helper`, `rq-item-name` | Text, as above | 74, 25, 14 |
| `rq-count` | A count in a badge. Takes over from `rq-tab-count` | 12 |
| `rq-link` | An underlined link in text | 10 |
| `rq-focus-inset` | A focus ring inside its box. Copies of the usual ring are deleted, since `:focus-visible` draws it | 25 |
| `rq-filter-chip` | One of a row of filters over a list | 4 |
| `rq-form-body`, `rq-panel-strip` | The form under an `rq-form-head`, and a tinted strip at the foot of a panel | 6, 5 |
| `rq-panel`, `rq-strip` | Already there. Copies use them | 9, 5 |

**What moves:** a rule whose declarations are those of a shared class, alone or with others. The others stay in
the component. **What stays:** a combination that fewer than 3 components have, plain sizing such as a
width or a flex basis, and a rule that only applies in some state or window.

## Steps

The layout move comes first, on its own, because it must not change a pixel. The text changes come after it, so
each visible difference has a reason.

1. **Baseline.** Add the missing routes and the New item forms to `ui-review.walk.ts`. Let it reuse a named
   project, so that two runs show the same data. Record screenshots, axe results and measured text for every
   page, in light and dark, wide and narrow.
2. **Layout.** Add the layout classes and move the copies. Compare with the baseline: no pixel may differ.
3. **Text.** Titles, headings, labels, helper text, sidebar, icons and the one grey. Compare again, and look at
   every page that differs.
4. **Tests.** The two below.
5. **Docs.** `UI_DESIGN_GUIDE.md`, `SHARED_UI_COMPONENTS.md` ("Shared page styles"), `theme/README.md`, and the
   size of #655 in the release plan.

Sub-agents can take step 2 by feature folder, since the folders don't share files. The main agent writes
`styles.scss` first and does `shared/` itself.

## Decisions made while building

1. **A script moved the rules, not a person.** It read each template with Angular's own parser, moved a rule only when
   it could tell exactly which elements the rule styles and that no other rule would then win, and listed the rest to do by
   hand. It isn't part of the repository.
2. **The copied-styles test found 14 copies** that the script and the review had missed, such as `app-field`'s own label
   and helper text.
3. **`rq-label` and `rq-helper` set no line height,** so that no list row changes height. `app-field` keeps its own.
4. **Four filter rows became one style.** Open issues, project search, the import review and Traceability's gaps had
   almost the same one. Project search's selected filter takes the look of the others, and the import review's text goes
   from 12.25px to 14px.
5. **An element's page on a phone** gets a gap between "Relationships" and the button beside it, which touched. It is
   the one difference that the layout step made.
6. **The walk compares better:** it turns transitions off and waits longer, since a focus ring caught halfway showed up as a
   difference between two runs of the same build.
7. **The Delete project dialog's warning** broke into columns, because its text and bold words were separate flex items.
   It was so before this ticket, and is one `<span>` now.

## The design guide

- **5 Colors, 8 Spacing:** the tokens that exist, and dark mode as shipped.
- **6 Typography:** the table and the exceptions above, Figtree, and the test that keeps it.
- **7.4 to 7.8:** forms, page headers, section headers, search and counts as they are now, with the shared
  component or class for each.
- **4.3, 9 Discussions and 11 Narrow screens:** no longer future work.
- **13 File organization:** the current folders.
- **14 References by id:** item links and routes use keys (#648).
- The introduction no longer calls the app a replacement for the Echo2 UI, and 4.2 points to the right
  section for unsaved changes (7.11).

What is still planned, such as unread responses (3.2.2), stays marked as future.

## Test plan

- **`theme/no-hand-set-text.spec.ts`:** fails when a component sets `font-size`, `font-weight` or `font` to anything
  but a token or `inherit`, in its styles or its template, or gives a `--rq-text-*` or `--rq-font-*` token a typed
  value. The C4 drawing is the only file it skips.
- **`theme/no-copied-styles.spec.ts`:** fails when a component's rule repeats all the declarations of a shared class,
  and names the class to use. It reads the classes from `styles.scss`, so there is no second list to keep.
- Both get a case that proves they catch an offender.
- **Specs that select `.rq-section-title`** move to `.rq-subheading`.
- **The walk,** before and after, as in the steps. axe must report nothing it didn't before.
- **The Playwright suite,** in full in the workspace before the hand-over, so that CI runs once.
- The frontend gates: lint, both typechecks, the unit suite, and a production build for the style budgets.

## Risks

- **Many files, small edits.** About 150 components change, counting the text step. No PR is open now. A ticket that starts before this
  one merges will conflict in templates.
- **States the walk doesn't open,** such as dialogs, drawers and the wizard's later steps. A rule moves only when
  its declarations match the class exactly, and the Playwright suite opens most of them.
- **Long titles at the large size.** A name can be 255 characters, and the project and report editors now show it
  large. The title wraps anywhere, and the walk gets a project with a long name.
- **#683's screenshots** come after this ticket, as planned.

## Out of scope

- Moving Projects and the other pages with the old look to the redesigned layout. They get the text styles only.
- New components, and changes to what is on a page.
- The user guide (#683).

## AC mapping

| Acceptance criterion | Covered by |
|---|---|
| The guide lists one size and weight for each kind of text, with its class, and its other notes are correct | Step 5, "Contract: the text styles", "The design guide" |
| Every page uses those styles, and exceptions are listed with a reason | Step 3, the exceptions table, the measured text after |
| Copied styles move to `styles.scss` or a shared component | Step 2, `no-copied-styles.spec.ts` |
| A test fails when a component sets a font size by hand | `no-hand-set-text.spec.ts` |
| Every page is compared before and after in light, dark, wide and narrow, and axe reports nothing new | Steps 1 to 3, the extended walk |
