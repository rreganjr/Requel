# Shared UI Components — the Requel Angular component layer

This is the architecture and adoption reference for the shared UI layer in
`requel-angular/src/app/shared/` (plus the cross-cutting services in `core/`). It is the
component-layer companion to `doc/ui/UI_DESIGN_GUIDE.md` — that guide covers the *visual* system
(layout, color, typography, spacing); this one covers *which components exist, when to reach for
them, and the contracts they uphold*.

It was written as the consolidation capstone of the look-and-feel epic (`doc/work/2.0/124-remediation-rollup.md`,
issue #146). Most of the shared layer was built incrementally by the epic's N-primitive and
remediation tickets; this document ratifies that layer so future work composes it instead of
re-deriving page headers, form grids, action rows, relationship tables, and error handling.

## 1. The layer boundary

There are three homes for front-end code. Put a thing in the lowest layer it can live in.

- **`shared/`** — reusable, **domain-agnostic** UI. A shared component knows about *presentation*
  (a table, a field, a banner, a dialog shell) and emits events; it does **not** know about goals,
  scenarios, or the command API. If a component would import a domain service or a domain DTO by
  name to *do* something (not just to type a row), it does not belong here.
- **`features/**`** — **domain-specific** screens and widgets: the editors, the list pages, and any
  piece that speaks to a specific aggregate. Features *compose* shared components and own the
  commands, the routing, and the domain wiring.
- **`core/`** — app-wide **services** and guards (auth, event stream, preferences, and the
  `AnnouncerService`). Cross-cutting behavior with no template of its own lives here.

Two consequences worth stating outright:

- **Shared components emit, hosts command.** `app-relationship-section` raises `(add)`/`(remove)`;
  the editor decides which dialog opens and issues the `AddGoalToGoalContainer` command. This keeps
  the shared layer testable in isolation and reusable across aggregates.
- **A shared component never reaches into a domain service.** The one seam is *data in, events
  out*, plus projected templates for the parts only the host knows how to render (a row's cells).

## 2. Principles the layer enforces

Every shared UI component is expected to hold to these. New ones should too (see §7).

- **Standalone + `OnPush`.** No NgModules; `changeDetection: ChangeDetectionStrategy.OnPush`. State
  arrives as inputs/signals so change detection stays cheap and predictable.
- **Theme tokens only.** Colors, spacing, and radii come from the design tokens
  (`--rq-*`, `--p-*`), and text sizes from the shared classes. Tests fail on a hand-typed color, size or weight, and
  on a copy of a shared class. See `UI_DESIGN_GUIDE.md` §5, §6, §8.
- **`data-testid` is forwarded, never hard-coded away.** Components take testid inputs and forward
  them to their interactive elements, so unit and e2e selectors survive a refactor. This is why the
  #129/#130 migrations could swap markup without touching e2e.
- **Accessibility is a contract, not a nicety** (see §5). Icon-only controls carry accessible names;
  dialogs are real modals; status is announced through a live region; every component ships an axe
  spec.
- **No domain logic.** Row identity, labels, and commands are supplied by the host via inputs and
  projected templates.

## 3. Component inventory

Grouped by role. Selector, one-line purpose, when to reach for it, and the epic issue/plan that
introduced it.

### Shell & layout

| Component | Selector | When to use | Origin |
|-----------|----------|-------------|--------|
| `ListPageComponent` | `app-list-page` | The frame for any list screen: title, optional search slot, projected table/content. Pair with `app-data-table`. `layout="open"` is the project pages' layout (#632): a large title with the view switch and the main action beside it, the content straight on the page, an optional `description` or `[summary]` slot under the title and a `[before]` slot above it. | app shell #154/#128, #632, #622 |
| `PageHeaderComponent` | `app-page-header` | The title row for an editor/detail page (title + projected actions). | app shell #154/#128 |
| `EntityEditorComponent` | `app-entity-editor` | The frame of every entity editor: header and `[actions]` slot, save-error and changed-elsewhere banners, loading / load-error / not-found / ready states, the body (an `ng-template rqEditorBody`, built only when ready), then Annotations and Sources. Dialogs go in the always-rendered `[after]` slot. An item's page can have tabs instead of one body: see "Item pages with tabs" below. | #525, #625 |
| `ReviewStatusComponent` | `app-review-status` | An editor's review status (Draft, In review, Approved), who approved it and when, the changed-since-approval tag, and the Submit for review / Back to draft / Approve / Revoke actions by permission; Approve disabled with the blocking must-resolve issues listed. Projected into the editor shell's `[status]` slot; emits the command's entity so the editor takes the new version. | #501 |
| `ReviewCellComponent` | `app-review-cell` | A list row's review status tag, with a warning icon when changed since approval. | #501 |
| `ReviewFilterComponent` | `app-review-filter` | A list toolbar's review-status filter (a status, or changed since approval), kept in the `review` query parameter; pair with `matchesReviewFilter`. | #501 |
| `ListState` / `listState()` | — | A project list's filter text, own filters, sort and page, held in the URL. See "Project lists" below. | #632 |
| `list-return` (util) | — | The way back to a list: `returnToList` for an item's page, `listReturn` to check a list address that came from outside. `carriedListState()` goes on every link inside the page, so its history entries keep the list. | #632, #625 |
| `use-case-return` (util) | — | The way from a use case to its scenario's editor and back: what the editor's address carries, the check that the scenario is one of the use case's, and the link back. The same from a scenario to a step's page, which takes the use case along. | #625, #628 |
| `rebaseForm` (util) | — | Takes what the server has now into a form with unsaved changes: the fields the user left alone get the new values. Says when both changed the same one. | #628 |
| `EditorActionsComponent` | `app-editor-actions` | The standard Save/Cancel (and friends) action row for editors. | app shell #154/#128 |
| `BreadcrumbComponent` | `app-breadcrumb` | The top-bar breadcrumb trail resolved from the route. A page whose address doesn't show where it belongs names its `parents` in the route's data (#641). | app shell #154/#128 |
| `SidebarNavComponent` | `app-sidebar-nav` | The grouped, collapsible project/entity navigation tree. | app shell #154/#128 |

### Form primitives

| Component | Selector | When to use | Origin |
|-----------|----------|-------------|--------|
| `AppFieldComponent` (+ `appFieldControl` directive) | `app-field` / `[appFieldControl]` | One labelled form field with consistent label/hint/error wiring. Wrap the control; put `appFieldControl` on the input. `[stacked]` puts the label above the control and `[optional]` marks it (#619). `[helperBelow]` puts the helper text under the control (#641). | #158 (N5) |
| `AppFieldGroupComponent` | `app-field-group` | A two-column row layout for `app-field`s (label/control grid). | #172 (3.1a) |
| `ChoiceCardsComponent` | `app-choice-cards` | A choice of one as cards, each with an icon, a name and a line about it. Native radio buttons. `[across]` sets them side by side. | #619 |
| `StagedFileComponent` | `app-staged-file` | A file chosen but not sent, with its name and Change file. The page's own button sends it. | #619 |
| `PasswordRevealComponent` | `app-password-reveal` | Goes around a plain password input and adds a button that shows it, which works by keyboard. | #642 |
| `SettingRowComponent` | `app-setting-row` | A setting that applies as soon as its switch is flipped: name, what it does, On or Off in words, and Saving…, Saved or why it failed. The page sends the change; `SettingWrites` (`features/assistants`) does the optimistic change and the undo. | #638 |
| `AppWizardStepComponent` / form wizard | `app-wizard-step` | Multi-step create flows (details → tags → relations). Steps commit as the user advances. | #158 (N5) |
| `form-errors` (util) | — | Maps reactive-form validation errors to display messages; used by the field components. | #132/#133 |
| `validation-limits` (util) | — | Client-side size/format caps that mirror the backend bean-validation constraints. | #171 |

### Data display

| Component | Selector | When to use | Origin |
|-----------|----------|-------------|--------|
| `AppDataTableComponent` | `app-data-table` | Any list/table surface: sortable columns, client search, paginator, row actions, empty state, and real name links (`link` column). Used by all list pages. With `[list]` it takes on the project lists' layout and URL state, and with a `#rowExpansion` template its rows open in place (see below for both). `[currentRow]` marks the link of the row the page has selected. | #157 (N4), links #129, #632, #621, #622 |
| `ListNoMatchComponent` | `app-list-no-match` | What a project list shows when its filters match nothing: clear them, or search the project for the text. Rendered by `app-data-table`. | #632 |
| `RelationshipSectionComponent` | `app-relationship-section` | An add/list/remove block for linked entities in an editor (header + Add + row list + remove). Owns focus return + status announce. `layout="rows"` is the look of the redesigned item pages: a panel with one link per item, from `rowText`, `rowLink`, `rowMeta`, `rowTag` (a tag after the name) and `rowIcon` (one icon, or a function for one each) instead of a `#row` template, and a `headerAction` slot. | #130 (2.3), #625, #627, #630 |
| `AppCardComponent` | `app-card` | The content-surface/card wrapper for a panel or form section. | #156 (N3) |
| `AuthPageComponent` | `app-auth-page` | The frame of a page outside the signed-in app: the Requel bar and one card with the page's title and form. | #642 |
| `AppTagComponent` / `AppChipComponent` | `app-tag` / `app-chip` | Status tags and value chips with the shared severity system. | #155 (N2) |
| `severity` (util) | — | Maps a domain status/tone to a tag/chip severity. | #155 (N2) |
| `CoverageBarComponent` / `CoverageLegendComponent` | `app-coverage-bar` / `app-coverage-legend` | A two-part traceability coverage bar and its key. The bar is hidden from assistive technology, so always show the count in words beside it. | #617 |

### Project lists

The project lists (Goals, Use cases, Stories, ...) share one layout and one way to hold their state (#632).
A list page adds:

- `readonly list = listState('goals', { sort: 'name', filters: ['review', 'tag'] })`: the list's URL
  segment, its default sort, and the names of the query parameters it filters by itself. The filter text is
  `q`, the sort `sort=name` or `sort=-name`, the page `page`.
- `<app-list-page layout="open" [fill]="true" [showSearch]="false">` with the view switch and the main
  button as `actions`.
- `<app-data-table [list]="list" [noun]="['goal', 'goals']" [totalRows]="goals().length" [loadError]="…"
  (retry)="…">`, with the page's own filters in the `toolbarActions` slot. `value` is the rows those filters
  leave; the table applies the text, the sort and the page. Give the first column an `icon`, a `link` and,
  when there is one, a `description`. When a list has two kinds of row, `icon` can be a function of the row
  (#631, a stakeholder with an account and one without), and `tag` names the kind beside the name (#630, an
  actor that is a person or a system). `related` adds a line with a link of its own under the name (#633, an
  alternate name's preferred term).

Read and write the page's own filters with `list.param('tag')` and `list.set({ tag: '7' })`, which also goes
back to the first page. Open items with `list.open(commands, id)`: the item's page then returns to the list as
it was through `returnToList(router, projectName, 'goals')`. Add a new list to `LIST_LABELS` in
`shared/list-return.ts`.

A list outside the projects gives `listState` its `base`, such as `/organizations` (#638). It then has no project
search to offer when nothing matches. An Admin list, such as `/users`, has nothing it belongs to, so its `base` is
`''`, and its items' pages return to it with `returnToList(router, '', 'users', '')` (#641).

**Rows that open in place** (#622, Open issues): project `<ng-template #rowExpansion let-row>` and pass the open
row, one of `value`'s own objects, as `[expandedRow]`. It shows in a full-width row under that one, and stays
within the window when the columns scroll. The page has the button, in its `#rowActions` template, with
`aria-expanded` and `aria-controls`, and keeps which row is open in the URL. Opening a row leaves the ticked ones
alone. `showRow` goes to the page a row is on, for a link to it. Open issues puts its bulk toolbar
in the `filterPanel` slot.

Write query parameters through `ListState` or `QueryStateService`, not `router.navigate`: two writes close
together would otherwise lose the first.

A list can also have (#635, the baseline history first):

- `[rowGroup]`: the heading each row comes under, such as its month. Sort `value` so that rows with the same
  heading are together. The heading is repeated at the top of each page.
- `[rowClass]`: a class for a row, such as one that marks it as chosen.
- A panel between the filters and the rows, in the `filterPanel` slot, and a line under the rows, in the
  `tableNote` slot.
- `ordered` on the column the rows always come in the order of, and `headerHidden` on a column of buttons.

### Item pages with tabs

A redesigned item's page has tabs (#625, the use case first). `app-entity-editor` holds them:

- `[tabs]="tabs()"`: the key, label and count of each. The shell adds **Notes & issues** last, with the
  item's annotations and sources.
- `<ng-template rqEditorTab="actors">` for each tab's content. It is built, and loads, when the tab is
  first opened, and stays built after that.
- `[lead]` above the title for the way back, and `[summary]` under it.
- The tab is in the URL as `tab`; the first one leaves it off. Link to a tab with
  `[routerLink]="[]" [queryParams]="{ tab: 'actors' }" queryParamsHandling="merge"`.

Add the type to `TABBED_TYPES` in `shared/entity-routes.ts`, so links to its issues open the right tab.
Put the facts under the title in an `rq-item-summary`, and a tab's sections in an `rq-item-sections`.

A tab that shows the same thing two ways, such as a list and a graph, keeps the choice in the URL as `view`
(#625, #627), with the default left off. What a tab shows of the item comes from the item the page has read,
so the tab's count and its content agree.

There are two places for the form:

- **On the first tab, by permission** (#626, the story; #627, the goal; #630, the actor; #633, the glossary term), when the item is its own text. Pass `[canEdit]`
  and give the tab two templates, `rqEditorTab="story" rqEditorTabFor="edit"` with the form and
  `rqEditorTab="story" rqEditorTabFor="read"` with the static page. Someone who can edit starts on the
  form. A tab stays built, so what was typed is kept while another is open, and `dirtyCheckGuard` asks
  when the page is left. Links added on another tab change the item too: warn that it changed elsewhere
  only when a field of the form did (`warnIfDraftIsBehind` in `story-editor.ts`, `goal-editor.ts`, `actor-editor.ts` and `term-editor.ts`).
- **Behind an Edit link** (#625, the use case), when the item is mostly what is linked to it. The form is
  the page with `edit` in the URL, so Back leaves it: pass no tabs, and the shell shows `rqEditorBody`.
  Give the route `runGuardsAndResolvers: whenLeavingTheForm` beside `dirtyCheckGuard`, or leaving the form
  won't ask about unsaved changes. Ignore `edit` for someone who can't edit.

**One save for the whole page** (#628, a scenario's steps and details): Save is in the page's header, on every tab. The
steps are a list of links to records that other scenarios may use, so a row that is only moved or linked is sent as
its id. Say on the row that it is shared, and edit a shared one on its own page, which lists what the edit changes.
When the item changes elsewhere, put the unsaved changes on top of it, by field (`rebaseForm`) and by row
(`rebaseRows` in `features/scenarios/step-sequence.ts`), so that saving again undoes nobody's change.

**A form on each of two tabs** (#631, a project user's details and access): each tab has its own save button and
its own draft, and a save commits only what is on its tab. Allow one save at a time, since both move the item's
version. `hasUnsavedChanges` covers both drafts. When the item changes elsewhere, refresh a draft that has no unsaved
changes, and warn only when one that has them is behind (`stakeholder-editor.ts`). A form that is a set of choices,
such as the permissions, can take in what changed and keep the unsaved choices on top, so that saving again after
a conflict undoes nobody's change (`PermissionMatrix.rebase`).

**A change to many items at once** (#633, the replacement of an old wording): show it first in a dialog that writes
nothing, with what changes and the exact items. Confirming sends those items and the values the user saw, so the
server refuses the whole request when they are out of date. Then list what was changed and what wasn't, and why
(`term-usage.ts`).

### Shared page styles

Classes in `src/styles.scss` for what should look the same, or is set out the same, on every page (#617, #655).
Use them in the template. A component's own rule wins over them, so it keeps only what is different:

```html
<div class="head rq-row-wrap rq-between">   <!-- .head { gap: var(--rq-space-2) var(--rq-space-4); } -->
```

`theme/no-copied-styles.spec.ts` fails when a component's rule repeats one of them, and names it. When a third
component needs the same combination, add a class here.

**Layout**

| Class | Use |
|-------|-----|
| `rq-row` | Things side by side, centered, with the usual gap. |
| `rq-row-wrap` / `rq-wrap` | The same when they wrap / wrapping without centering them on the line. |
| `rq-stack` | Things one under the other, with the usual gap. |
| `rq-gap-1` / `-3` / `-4` / `-6` | With one of those, a gap other than `--rq-space-2`. |
| `rq-between` / `rq-end` | With a row, pushed apart / to its end. |
| `rq-fill` | A component's host that takes the height it is given, so that its content scrolls inside it (#221). |
| `rq-plain-list` | A list with no bullets, margin or padding. |

**Text.** Which is for what is in `UI_DESIGN_GUIDE.md` §6.

| Class | Use |
|-------|-----|
| `rq-page-title` | The page's `h1`. `app-page-header` has it. |
| `rq-lead` | The line of text under it. |
| `rq-heading` / `rq-subheading` | A section of the page / a section inside a panel, a card or a strip. |
| `rq-item-name` | What a row, a card or a choice is called. |
| `rq-label` / `rq-helper` | A label / a hint, a note, or a fact under a name. |
| `rq-quiet` | Body text that matters less. |
| `rq-caption` / `rq-eyebrow` | Small print / the same in capitals, over a title. |
| `rq-link` | An underlined link or button in text. |

**Panels and parts**

| Class | Use |
|-------|-----|
| `rq-action-link` | A link or button that leads somewhere, such as "View gaps →". |
| `rq-filter-chip` | One of a row of filters over a list. Say which is on with `aria-pressed` or `aria-current`. |
| `rq-count` | How many there are of something, beside its name. |
| `rq-focus-inset` | The focus ring drawn inside, for a row or a tab at an edge that would cut it off. |
| `rq-panel` / `rq-strip` | A bordered panel / a tinted one. |
| `rq-panel-strip` | A tinted strip at the foot of a panel. |
| `rq-panel-head` / `rq-panel-body` / `rq-panel-foot` | A panel in parts: its heading, its form or facts, and its buttons (#641). |
| `rq-panel-fields` | The fields in one, with their labels above them and no lines between (#641). |
| `rq-form-panel` / `rq-form-head` / `rq-form-body` | A panel with a form in it, its bar with the heading and Save, which stays in view, and the form (#626). |
| `rq-prose` | An item's own text to read, with a `<p>` for each of its `paragraphsOf` (`shared/paragraphs.ts`) (#626, #627). |
| `rq-key` | An entity's key, such as `GO-7Q2K9M`. |
| `rq-icon-tile` | An item's icon on a tinted tile (#632). Take the icon from `ENTITY_ICONS`. |
| `rq-item-link` | The link that names an item in a list (#632). |
| `rq-item-summary` | Under an item's title (#625): its facts (`rq-item-fact`), then `app-review-status` with `rq-item-review`. |
| `rq-item-sections` | The panels in one of an item's tabs, evenly spaced (#625). |
| `rq-tabs` | The tabs of an item's page (#625). `app-entity-editor` renders them. |

### Feedback & state

| Component | Selector | When to use | Origin |
|-----------|----------|-------------|--------|
| `EmptyStateComponent` | `app-empty-state` | The "nothing here yet" state — title, guidance, optional primary action. | #131 (2.4) |
| `LoadingStateComponent` | `app-loading-state` | The skeleton/loading state for a panel or list. | #131 (2.4) |
| `ErrorStateComponent` | `app-error-state` | The retryable "failed to load" state (replaces the content). | #131 (2.4) |
| `SubmitErrorComponent` | `app-submit-error` | The inline save/API error surface at the top of an editor, with retry. `[heading]` says what failed, over a message about what to do (#642). | #133 (3.2) |
| `InlineErrorComponent` | `app-inline-error` | A small inline error message (e.g. under a control or mini-form). | #133/#134 |
| `UpdateBannerComponent` | `app-update-banner` | Non-modal "a newer version is available" banner when a background update lands on unsaved edits. | #140 (4.6) |
| `AnnouncerService` (core) | — service — | Polite live-region announcer for async/SSE status (wraps CDK `LiveAnnouncer`); `announce` + coalescing `announceThrottled`. | #140 (4.6) |

### Dialogs & selectors

| Component | Selector | When to use | Origin |
|-----------|----------|-------------|--------|
| `EntitySelectorDialogComponent` | `app-entity-selector-dialog` | Pick an existing entity to link (goal/actor/story/scenario…), with type/exclude filters. Accessible `p-dialog`. | dialogs #139/#136 |
| `ScenarioSelectorDialogComponent` | `app-scenario-selector-dialog` | Pick a scenario (sub-scenario flows). Accessible `p-dialog`. | dialogs #139/#136 |

### Domain sections (shared widgets used across editors)

| Component | Selector | When to use | Origin |
|-----------|----------|-------------|--------|
| `AnnotationsSectionComponent` | `app-annotations-section` | The IBIS annotation/discussion block attached to a domain entity. | annotations layer |
| `TagSelectorComponent` | `app-tag-selector` | The tag add/remove control for an entity. `[strip]` is the compact look for the foot of an `rq-panel`: the chips, and a **Manage tags** button that shows the rest. | tag work, #627 |
| `AiReviewButtonComponent` | `app-ai-review-button` | **Review with AI**, beside an editor's Save. On a page with tabs, pass `findingsPlace="under Notes & issues"`, so its status says where the findings are. | #387, #627 |
| `DiagramComponent` | `app-diagram` | A Mermaid diagram, with its loading and error states, source and download. The `[toolbar]` slot is for the page's own controls. `[framed]` puts a border around it and the controls in a bar. | #576, #625, #627 |
| `TagDraftComponent` | `app-tag-draft` | Tags for something not created yet: `[(tags)]` holds them and nothing is written. Use `app-tag-selector` once the entity exists. | #619 |
| `FileUploadButtonComponent` | `app-file-upload-button` | A styled, accessible file-picker button. | shared |

> These "domain sections" sit at the edge of the boundary: they are reused across features but
> lean on domain services. Keep new ones here only when they are genuinely cross-feature; a widget
> used by a single editor belongs in that feature.

## 4. Adoption guidelines — reach for the primitive, not the hand-rolled markup

When you catch yourself writing one of the left-hand patterns, use the right-hand component instead.
As of #146 the app has **no** remaining hand-rolled instances of these — keep it that way.

| Repeated pattern | Use |
|------------------|-----|
| A page title + actions row | `app-page-header` |
| An entity editor's header, banners, load states and Annotations/Sources sections | `app-entity-editor` |
| Tabs on an item's page | `[tabs]` on `app-entity-editor` (§3, "Item pages with tabs") |
| A link to an item's page | `entityRoute(projectName, entityType, id, entityKey)` in `shared/entity-routes.ts`, or `item.entityKey ?? item.id` as the last segment of a `routerLink`. The key keeps the link working after an import or a restore; a link by id still opens the item, then the address changes to its key. |
| A Save/Cancel button row | `app-editor-actions` |
| A list/table screen frame | `app-list-page`; a project list also takes a `ListState` (§3, "Project lists") |
| A data table (sort/search/paginate/row actions/name links) | `app-data-table` |
| A labelled form field | `app-field` (+ `appFieldControl`); rows via `app-field-group` |
| A multi-step "create" flow | `app-form-wizard` / `app-wizard-step` |
| A create flow that writes only at the end | `app-form-wizard layout="top"`: the steps in a row, Back, and `continueLabel` for what each button does; `returnTo` opens the step to fix (see `new-project.ts`) |
| Tabs over one panel, with an icon or a count each | `app-icon-tabs` (the page draws the panel) |
| An add/list/remove list of linked entities | `app-relationship-section` |
| A "pick an existing entity" modal | `app-entity-selector-dialog` / `app-scenario-selector-dialog` |
| A panel/section surface | `app-card` |
| A status tag / value chip | `app-tag` / `app-chip` |
| Empty / loading / failed-to-load states | `app-empty-state` / `app-loading-state` / `app-error-state` |
| A save/API error banner | `app-submit-error`; a field-level error → `app-inline-error` |
| Async/SSE status for assistive tech | `AnnouncerService`; a "newer version" prompt → `app-update-banner` |

## 5. Accessibility contract (AC3)

Accessibility is enforced, not assumed:

- **Every shared UI component ships a `*.a11y.spec.ts`** that renders the component and asserts **no
  axe-core violations**, using the shared helper `shared/testing/a11y.ts`
  (`expectNoAxeViolations(element)`, and `getOpenDialog()` for modal checks). This is the a11y
  baseline the CI unit suite enforces; there are 13 such specs today.
- **Icon-only controls carry an accessible name** (`ariaLabel` / visually-hidden text) — remove
  buttons, the data-table `⋯` trigger, the update-banner dismiss, etc.
- **Modals are real modals** — all dialog content uses Optimus UI `p-dialog` with `[modal]`,
  `[focusOnShow]`, and a `closeAriaLabel` (issue #139); no hand-rolled overlays remain.
- **A page opens with the focus nowhere** (issue #703), unless it moves the focus itself, as sign-in
  and search do. So the first Tab reaches "Skip to content". `ignoreUnsetAutofocus`
  (`core/stray-autofocus.ts`) keeps Optimus UI's buttons and selects from taking it.
- **Background status reaches assistive tech** — async/SSE updates announce through the polite live
  region behind `AnnouncerService` rather than silently mutating the DOM (issue #140,
  WCAG 4.1.3 / 2.2.2).
- **Table headers are never empty** — an actions column still renders a visually-hidden `<th>` label.

When you add or change a shared component, add or update its a11y spec in the same PR.

## 6. Worked examples (AC2)

Two canonical, fully-composed pages. Read these to see "how a screen is built now."

**`features/goals/goal-list.ts` — a list page.** Frames with `app-list-page`, renders rows with
`app-data-table` (sortable columns, a real `link` name column per #129, an empty state via
`app-empty-state`, and a `⋯` row-action menu), and keeps its state in the URL with a `ListState` (#632). The component owns no table markup of its own.

**`features/goals/goal-editor.ts` — an editor.** The frame is `app-entity-editor` (#525): it owns
the `app-page-header` title, the actions row, the banners, the loading / load-error / not-found
states, the tabs, and the Annotations and Sources sections. The editor supplies its actions, its tabs and
its dialogs (see "Item pages with tabs" and #627). The form is built from `app-field` in an `rq-form-panel`, with
`app-tag-selector` as a strip at its foot; the create path is driven by `app-form-wizard`/`app-wizard-step`. What
references the goal is in `app-relationship-section`s with `layout="rows"`, and the related goals are a list or an
`app-diagram`; save/API errors surface through `app-submit-error`,
loading/failed states use `app-loading-state`/`app-error-state` and a cross-session update raises
the `app-update-banner` (all three placed by the shell); the editor announces via `AnnouncerService` (#140). The only bespoke markup left is the
goal-specific relation-type dialog — everything structural is a shared primitive.

Every other editor and list page follows the same composition; goal is simply the reference.

## 7. Adding a new shared component

Checklist, so the layer stays coherent:

1. It is genuinely reusable and domain-agnostic (else it belongs in a feature). No new N1–N5
   primitive was needed for #146 — the bar for "new shared component" is high.
2. Standalone, `OnPush`, theme tokens only, `data-testid` inputs forwarded to interactive elements.
3. Data in via inputs; behavior out via `@Output`; host-specific rendering via projected templates.
4. A unit spec **and** a `*.a11y.spec.ts` (axe) in the same PR.
5. Add a row to the §3 inventory and, if it introduces a pattern, a line to the §4 adoption table.

## Cross-references

- `doc/ui/UI_DESIGN_GUIDE.md` — the visual system (layout, color, typography, spacing, Optimus UI config).
- `doc/work/2.0/124-remediation-rollup.md` — the epic rollup and per-ticket plans.
- Per-component plans: `156-app-card-plan.md`, `157-data-table-plan.md`, `158-form-wizard-field.md`,
  `130-relationship-section-plan.md`, `140-async-sse-announcements-plan.md`, and the #131/#155/#172
  entries in the rollup.
- `doc/architecture/AUTH_ARCH.md` — the authorization model the command hosts rely on.
