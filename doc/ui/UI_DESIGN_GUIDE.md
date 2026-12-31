# UI Design Guide — Requel Angular Frontend

This document defines the layout, navigation, visual design, and component patterns
of the Angular app. It is the source of truth for all UI implementation decisions.
What each shared component and class is for is in `SHARED_UI_COMPONENTS.md`.

---

## 1. Page Layout

The application uses a fixed **header + sidebar + main content** layout.

```
+--------------------------------------------------------------+
|  [Logo] REQUEL                          [Account Menu (...)] |
+-------------+------------------------------------------------+
|             |                                                |
|  Sidebar    |  Main Content Area                             |
|  (accordion |                                                |
|   nav)      |  - List tables                                 |
|             |  - Editor forms                                |
|             |  - Detail views                                |
|             |                                                |
|             |                                                |
+-------------+------------------------------------------------+
```

- **Header**: full width, fixed top, ~48px height
- **Sidebar**: fixed left, 280px width, each group scrolls independently. The header's menu button
  hides and shows it, and the browser remembers which
- **Main content**: fills remaining space, scrolls independently

---

## 2. Header

### Structure
- **Left**: the button that hides and shows the sidebar, the logo (`logo_robot.png`) and "REQUEL",
  a button back to the previous page, and the breadcrumb
  - Clicking logo/app name navigates to the default landing page
- **Right**: **Search project** on a project's pages (#632), the appearance button for the theme and the
  accent color, and the account menu
  - Its trigger is the signed-in user's name (#641)
  - Dropdown contains: My account, separator, Sign out
  - Future: Help link in dropdown

### Design Notes
- No top-level navigation links in the header — all navigation lives in the sidebar
- The header's background is a dark shade of the accent color, in light and dark mode (see §5)
- Logo and text are white/light against the dark header

---

## 3. Sidebar Navigation

The sidebar uses an **accordion** layout with collapsible panels. Panel visibility
is role-based.

### Accordion Panels (top to bottom)

#### 3.1 Admin Panel (admin users only)
Visible when the user has `SystemAdminUserRole`.

- **Header**: "Admin" with a settings/cog icon
- **Content**:
  - One link for each page: **Users**, **Tags**, **Installation dictionary**, **Organizations** and
    **Maintenance** (#641). A page's own main button makes a new one, such as **New user**.

#### 3.2 Projects Panel (project users only)
Visible when the user has `ProjectUserRole`.

- **Header**: "Projects" with a folder icon
- **Content** (top section — actions):
  - **New** button — opens the new-project wizard; **only shown** if the user
    has the `createProjects` permission on their `ProjectUserRole`
  - **Import** button — triggers XML file upload; **only shown** if the user
    has the `createProjects` permission (import creates a new project)
  - **List** link — opens the searchable project list table in main content
  - **Domains** link — opens the domains catalog (#644)
- **Content** (below actions — project tree):
  - Only projects where the user is a `UserStakeholder` appear in the tree
    (admins with `SystemAdminUserRole` see all projects)
  - Projects are ordered by **recent activity** (most recent first), not
    alphabetically. The **List** view (main content) is the place for full
    alphabetical/searchable access; the sidebar tree is a *working set*.
  - Each project the user has access to appears as a collapsible tree node
  - **Project name** (clickable) — opens the project detail/editor in main content
  - **Expand arrow** — toggles showing child entity groups:
    - Stakeholders (count)
    - Goals (count)
    - Stories (count)
    - Actors (count)
    - Use Cases (count)
    - Glossary (count)
  - Each child group is a single non-expandable item showing the entity type name
    and count badge. Clicking opens a searchable list table for that entity type
    in main content.

#### 3.2.1 Project Activity & Recency

The sidebar tree lists the projects the user is most likely to care about right now (#678). The
project list page has every project, by name.

1. **Whose activity?** Anyone's. If other stakeholders are working on a project you're part of, that
   project moves to the top.

2. **What counts:** every command on the project sent through the API, from the app, the CLI or MCP.
   What an assistant writes on its own doesn't count. Every stakeholder can read every item type, so
   no change is left out for some of them.

3. **Order:** the last changed first. Two changed in the same second are in name order.

4. **Sidebar tree cap:** no more than `sidebarProjectLimit` projects (§3.2.3).

5. **Staleness:** a project with no activity for longer than `sidebarProjectStaleness` (§3.2.3) is
   left out.

6. **The open project** is always listed, whatever the settings say, as the sidebar marks the current
   page under it. It is on top of the cap, so opening a project doesn't push another one out.

7. **Show all (N)** ends the tree when a project is left out. It opens the project list page, and N is
   how many projects that has.

A saved preference changes the tree at once, without a reload.

**Where the date comes from:** `lastActivityAt` on the project reads is the project's latest
`command_audit_log.executed_at`, or the date it was created when it has none. The project list reads it
for all its projects with one query.

#### 3.2.3 User Preferences (separate from User entity)

UI configuration like the sidebar project cap does not belong on the `User` class.
`User` is concerned with identity, authentication, and contact info. UI preferences
are a different concern with a different change cadence — adding a new preference
shouldn't touch the auth model.

**Design:**
- A separate `UserPreferences` entity/class, associated 1:1 with a `User`
- The `User` class does not reference or depend on `UserPreferences` — the
  relationship is looked up separately, not navigated from User
- `UserPreferences` is its own aggregate — persisted in its own table
  (`user_preferences`), loaded by its own repository or service

**Initial preference fields:**

| Preference | Type | Default | Description |
|------------|------|---------|-------------|
| `sidebarProjectLimit` | int | 10 | Max projects shown in sidebar tree |
| `sidebarProjectStaleness` | enum | `3_MONTHS` | Hide projects with no activity older than this. Values: `1_MONTH`, `3_MONTHS`, `6_MONTHS`, `9_MONTHS`, `12_MONTHS`, `ALWAYS` |

> Additional preferences will be added as the UI evolves (e.g., sidebar panel
> collapse state, default sort orders, theme). The structure should accommodate
> key-value pairs or typed fields — decide when more preferences emerge.

**API surface:**
- `GET /api/user-preferences` — current user's preferences
- `PUT /api/user-preferences` — update current user's preferences
- Preferences loaded once on login, cached client-side

See `doc/work/2.0/UI_REFACTOR_PLAN.md` for implementation phasing.

#### 3.2.2 Notification Indicators (future)

Not built. The sidebar should indicate that a project has **unread responses** directed
at the current user in a discussion (see Section 9).

**What triggers a notification indicator:**
- Someone adds a Position to an Issue you created
- Someone adds an Argument to a Position you created
- Someone adds an Issue on an entity you created or last edited
- (Future) explicit @-mention in annotation text

**Visual treatment:**
- A small badge or dot on the project name in the sidebar tree (e.g., Optimus UI
  `p-badge` with severity `danger`, or a simple colored dot)
- The project should sort to the top of the tree (or at least above projects
  with no notifications)
- Clicking into the project clears the indicator (or navigating to the specific
  annotation does)

**Data model implications:**
- Requires a lightweight notification/unread-tracking mechanism — likely a
  `user_notifications` table with (user, project, annotation, read/unread, timestamp)
- The sidebar tree API (`GET /api/projects` or a new endpoint) would include a
  `hasUnread: boolean` or `unreadCount: number` field per project
- Polling or SSE push to keep the indicator current without manual refresh

> **TODO:** Design the notification data model and API surface first. The sidebar
> indicator is a consumer of that system, not the driver.

### Sidebar Behavior
- Accordion allows multiple panels open simultaneously
- Which panels and projects are open is kept in the browser's local storage
- Project tree loads on login/navigation and refreshes after mutations
- Sidebar has a subtle right border separating it from main content

---

## 4. Main Content Area

The main content area displays one view at a time, driven by route navigation
from sidebar clicks or direct URL entry.

### View Types

#### 4.1 List page
Used for: the project lists (Goals, Stories, Use cases, ...), Projects, and Admin's lists

- `app-list-page` around `app-data-table`: the title with the page's main button beside it, the filters,
  the table, and an empty state that says what to do next
- An item's name is a link. Rows aren't clickable as a whole
- The filter text, filters, sort and page are in the URL (#632), so Back and a copied link agree
- See "Project lists" in `SHARED_UI_COMPONENTS.md`

#### 4.2 Item page
Used for: a goal, story, use case, scenario, step, actor, stakeholder, glossary term, ...

- `app-entity-editor`: the way back, the item's name as the title, its key and review status, its tabs, and
  **Notes & issues** as the last tab
- Someone who can edit gets the form, and anyone else gets the text to read (#626)
- **Unsaved changes guard**: every form protects against losing what was typed (see §7.11)

#### 4.3 Discussions
Used for: the issues, positions and arguments on an item

- On the item's **Notes & issues** tab, and in place on **Open issues** (#622). See Section 9

---

## 5. Color Palette

Colors come from two places: the Optimus UI preset (`theme/requel-preset.ts`, the `--p-*` variables), and the
app's own tokens at the top of `styles.scss` (`--rq-*`). `src/app/theme/README.md` has the ramps.

| Token | Usage |
|-------|-------|
| `--p-primary-color` | Links, the main button, what is selected. The user picks the accent color (#159) |
| `--p-text-color` | Text |
| `--rq-text-muted-color` | Text that matters less. The one grey: use no other |
| `--rq-text-heading-color` | Titles and headings |
| `--rq-canvas-bg` / `--rq-card-bg` | The page / the panels and cards on it |
| `--rq-card-border` | Borders and dividers |
| `--rq-tint-bg` | A quiet tint of the accent: strips, table heads, a hovered row |
| `--rq-header-bg` / `--rq-header-fg` | The header bar |
| `--rq-tag-{primary,success,info,warning,danger,neutral}-{bg,fg}` | Tags, chips, counts and messages, by severity |
| `--rq-field-error-fg` | Validation errors |

### Notes
- A component names no color of its own. `no-hard-coded-colours.spec.ts` fails on one
- Text is at least AA against its background in both modes. The `*.a11y.spec.ts` files and the UI review walk run axe
- **Dark mode** is the user's choice, or follows the system (#159). Most tokens change with the preset. The
  few with a value of their own are set again under `.rq-dark` in `styles.scss`, and nowhere else

---

## 6. Typography

The font is **Figtree**, bundled with the app, at a base size of 14px. One size and weight for each kind of
text (#655), each from a class in `styles.scss`:

| Kind | Size / weight | Class | Where |
|------|---------------|-------|-------|
| Page title | 28 to 51.8px, by the window's width / 700 | `rq-page-title` | The page's `h1`, from `app-page-header` |
| Section heading | 21.7px / 700 | `rq-heading` | A section of the page, and a panel's `rq-panel-head` |
| Sub-heading | 16.8px / 700 | `rq-subheading` | Inside a panel, a card or a strip, and in an `rq-form-head` |
| Item name | 14px / 600 | `rq-item-name` | What a row, a card or a choice is called. `rq-item-link` when it is a link |
| Body | 14px / 400 | none | What text is without a class |
| Quiet body | 14px / 400, grey | `rq-quiet` | Body text that matters less |
| Label | 12.25px / 600 | `rq-label` | Field labels and legends, from `app-field` in a form |
| Helper text | 12.25px / 400, grey | `rq-helper` | Hints, notes, a fact under a name. The sidebar's links and projects are this size |
| Table text | 14px / 400, header 600 | none | From the preset |
| Small print | 10.5px / 500, grey | `rq-caption` | "Saved by" lines. Tags, chips and keys are this size too |

Pick the class by what the text is, not by its size, and the heading element (`h2`, `h3`) by where it is in the
page's outline.

### Exceptions

| What | Size | Why |
|------|------|-----|
| The title of a sign-in page | 28 to 31.5px | It is in a narrow card |
| REQUEL in the header bar (`rq-brand`) | 17.5px | The product's name, not a heading |
| An item's own text (`rq-prose`) | 14.9px | It is there to be read at length |
| The labels in a C4 diagram | 12 to 15px | Mermaid measures them before the drawing is on the page, where no token has a value |

### Notes
- A component sets no size or weight by hand. Where a class can't be used, it reads a `--rq-*` token.
  `no-hand-set-text.spec.ts` fails otherwise
- An icon beside text takes its size from it: `--rq-icon-sm`, or `--rq-icon-xs` for a chevron. One that stands
  alone is `--rq-icon-lg` or `--rq-icon-xl`

---

## 7. Component Patterns

### 7.1 Buttons

| Variant       | Optimus UI Severity | Usage                                     |
|---------------|------------------|-------------------------------------------|
| Primary       | (default)        | Save, Submit, primary action per view      |
| Secondary     | `secondary`      | Cancel, Back, alternative actions          |
| Danger        | `danger`         | Delete, destructive actions                |
| Text/Link     | `[text]="true"`  | Inline actions, sidebar links, icon-only   |
| Outlined      | `[outlined]`     | Secondary emphasis (Import, Export)         |

**Rules:**
- One primary button per view (the main action)
- Destructive actions require confirmation dialog
- Loading state on buttons during async operations
- Disabled when form is pristine (no changes to save)

### 7.2 Sidebar Accordion

**Optimus UI component**: `p-accordion` with `[multiple]="true"`

- Panels have icon + label in header
- Content area has action links/buttons at top, then scrollable content
- Project tree items use `p-tree` within the Projects panel

### 7.3 Data Tables (List Views)

**Optimus UI component**: `p-table`

Use `app-data-table`, not `p-table` itself. It has:

- A filter box above the table, with the page's own filters beside it
- Sortable column headers, pages, and an empty state
- The item's name as a link, and a `⋯` menu for a row's actions
- Where a page needs them: ticked rows for bulk actions (#507), rows that open in place (#622), and rows under
  headings (#635)

### 7.4 Editor Forms

- Every field is an `app-field`, which ties the label, the hint and the error to the control. Two short fields
  share a line in an `app-field-group`
- The label is beside the control where there is room for both and above it where there isn't. In a panel with
  `rq-panel-fields` it is always above
- A required field has a red asterisk after its label
- Save is in the head of the form's panel (`rq-form-head`), which stays in view. Other forms have it in a row at
  the foot

### 7.5 Page Headers

`app-page-header` renders the page's title, its only `h1`. `app-list-page` and `app-entity-editor` include it.
The line of text under a title is an `rq-lead`.

- Title on the left, action buttons on the right
- A title wraps rather than being cut off, since a name can be 255 characters

### 7.6 Section Headers

```html
<h2 class="rq-heading">Project coverage</h2>
<h2 class="rq-subheading">Edit goal</h2>
```

See §6 for which one. Neither has a margin of its own: the section around it spaces it.

### 7.7 Search Bar

A list's filter box is part of `app-data-table`: "Filter goals", over the table's left edge.

- Filters the table client-side across its text columns, as the user types
- When nothing matches, it offers to clear the filters or to search the whole project

### 7.8 Count Badges

How many there are of something, beside its name, on a tab or in a filter:

```html
Actors <span class="rq-count">4</span>
```

### 7.9 Feedback Messages

- What went wrong with a save goes above the form, in `app-submit-error`. A field's own error goes under the
  field. A page that can't load shows `app-error-state` in place of its content
- An error stays until the user acts on it
- A success that the page doesn't show by itself is a toast, which goes away by itself
- A change by someone else is an `app-update-banner` when there are unsaved changes, and otherwise just shows

### 7.10 Confirmation Dialogs

**Optimus UI component**: `p-confirmDialog`

- Required for: delete operations, discarding unsaved changes
- Shows clear description of the action and its consequences
- Primary button matches the action (e.g., "Delete" with danger severity)

### 7.11 Unsaved Changes Guard

A form with unsaved changes asks before the user leaves it, whether by a link, the sidebar or Back.

- The route has `dirtyCheckGuard`, and the page says whether it has any with `hasUnsavedChanges()`
- The browser's own dialog asks: "You have unsaved changes. Leave this page and discard them?"
- Moving between the tabs of an item's page asks nothing, since what was typed is kept
- When the item changes elsewhere, the fields that the user left alone take the new values (`rebaseForm`), and the
  user is told when both changed the same one

---

## 8. Spacing and Layout Tokens

| Token | Value | Usage |
|-------|-------|-------|
| `--rq-space-1` | 0.25rem | Tight gaps |
| `--rq-space-2` | 0.5rem | The usual gap between things side by side |
| `--rq-space-3` | 0.75rem | Inside a row |
| `--rq-space-4` | 1rem | Inside a panel, and between panels |
| `--rq-space-6` | 1.5rem | Between a page's sections |
| `--rq-space-8` | 2rem | Around a page outside the app, such as sign-in |
| `--rq-radius-sm` / `-md` / `-lg` | 4 / 6 / 8px | Small tags / controls and cards / panels |
| `--rq-page-max` / `--rq-editor-max` | 76rem / 48rem | The widest a page / an editor gets |
| `--rq-target-min` / `-comfortable` | 24 / 36px | The smallest a control can be to click (WCAG 2.5.8) |

A rem is 14px. Set things out with the shared classes (`rq-row`, `rq-stack`, `rq-between`, ...) before writing a
rule: "Shared page styles" in `SHARED_UI_COMPONENTS.md` lists them. `no-copied-styles.spec.ts` fails when a
component repeats one.

---

## 9. Annotation/Discussion UI (IBIS Model)

Requel has an IBIS-style discussion layer on every project entity. `app-annotations-section` shows it on an
item's **Notes & issues** tab, and `app-issue-discussion` shows one issue in place on **Open issues** (#622).

### Structure
```
+------------------------------------------+
| Annotations        [Add Note] [Add Issue] |
+------------------------------------------+
| > Issue: "Is this goal testable?"        |
|   > Position: "Reword to include..."     |
|     > Argument (supports): "This wou..." |
|     > Argument (opposes): "Too specif.." |
|   > Position: "Add acceptance criteria"  |
| > Note: "Discussed in meeting 3/10"      |
+------------------------------------------+
```

### Design Notes
- Collapsible tree of Issues > Positions > Arguments
- An argument's support is a tag with an icon and words, not only a color
- An issue shows its severity, whether it must be resolved, and whether it may no longer apply (stale). The most
  severe come first
- Resolving an issue is choosing one of its positions

---

## 10. Login Page

- The Requel bar over one centered card, `app-auth-page`, shared with the password change page (#642)
- Username and password fields, each with its label above it, and a button that shows the password
- **Sign in** button (primary)
- One message over the form when it fails. Wrong credentials, too many attempts and a server that didn't
  answer read differently, and none says which of the two fields was wrong
- No registration or recovery link: a line under the card points to the Requel administrator

---

## 11. Responsive Behavior

The app works from a phone's width up. The UI review walk (`npm run ui-review`) takes every page at 1440px and at
390px.

- Below 768px the sidebar starts hidden, the breadcrumb goes away, and **Search project** is only an icon
- Rows wrap, and a form's label moves above its control
- A table keeps its columns and scrolls sideways within itself. The page doesn't
- A component goes by the room it has, with a container query, before the window's width

---

## 12. Optimus UI Configuration

- **Theme preset**: Aura (via `@openng/optimus-ui-themes/aura`)
- **Icon library**: OpenNG icons (`@openng/icons/openng-icons.css`), which keep the `pi pi-*` class names
- **Key components used**: Button, InputText, Textarea, Select, MultiSelect, Checkbox, RadioButton,
  ToggleSwitch, SelectButton, Password, Dialog, ConfirmDialog, Table, Paginator, Tree, Accordion, Menu, Message,
  Toast, Tooltip

### Customization Approach
- Override Optimus UI design tokens via CSS custom properties where needed
- Prefer Optimus UI's built-in `--p-*` variables over hardcoded values
- Define Requel-specific tokens (`--rq-*`) only for branding not covered by Optimus UI

---

## 13. File Organization

```
requel-angular/
  src/
    styles.scss        — the app's tokens and shared classes
    app/
      core/            — services and guards
      models/          — TypeScript interfaces (DTOs)
      shared/          — reusable components (page header, data table, field, ...)
      theme/           — the Optimus UI preset, and the tests that keep styles to the shared ones
      features/        — a folder for each part of the app:
        admin/  auth/  users/                                       — installation and accounts
        projects/  search/  open-issues/  traceability/  baselines/ — the project
        goals/  stories/  use-cases/  scenarios/  steps/            — its items
        actors/  stakeholders/  terms/  dictionary/  references/
        model/  domains/  document-import/  reports/
        assistants/  consistency/                                   — checks and AI review
    environments/      — API base URL config
  public/images/       — logo, icons
  e2e/                 — Playwright specs, page objects, and the UI review walk
```

---

## 14. Implementation Notes

- All components use Angular standalone component pattern
- Forms are reactive forms (`ReactiveFormsModule`). `[(ngModel)]` is for a control outside a form, such as a filter
- Signals for component state, and zoneless change detection
- Navigation drives content — sidebar clicks update the route, main content
  renders the routed component
- Item pages receive context from route params (e.g., `/projects/:name/goals/:goalId`), where the id is the
  item's key, such as `GO-7Q2K9M` (#648)

### Entity References: By Id or Key, Not Name

A link to an item's page uses its key, which survives an export, an import and a restore (#648):
`entityRoute(...)` in `shared/entity-routes.ts` makes one. A link by id still opens the item, and the address
then changes to the key.

**Rule:** Every entity reference in a command should use `id` for unambiguous
identification. Use `name` only for display or when creating new entities that
don't yet have an id.

- Dropdowns that select existing entities should bind to the entity object (or
  its `id`), not just the display name
- Save payloads send `organizationId`, `projectId`, etc. — not name strings
- DTOs always include `id` and `version` so the client can reference and
  optimistically lock any entity it displays
- When an entity might be new (e.g., a user types a new organization name into
  an editable dropdown), the backend resolves `id` first, falling back to
  find-or-create by name

### Polymorphic DTOs: Nested Type-Specific Objects

When a domain entity has subtypes with divergent fields (e.g., `UserStakeholder`
vs `NonUserStakeholder`), use a shared DTO with a `type` discriminator and nested
type-specific detail objects — not a flat DTO with many nullable fields.

**Pattern:**
```typescript
interface StakeholderDto {
  id: number;
  version: number;
  name: string;
  type: 'user' | 'non-user';
  userDetails: UserStakeholderDetails | null;
  nonUserDetails: NonUserStakeholderDetails | null;
}
interface UserStakeholderDetails {
  username: string;          // all fields non-null within the nested type
  emailAddress: string;
  phoneNumber: string;
  teamName: string | null;
  permissionKeys: string[];
}
interface NonUserStakeholderDetails {
  text: string;
}
```

**Why nested over flat:**

- **TypeScript narrowing works.** Checking `stakeholder.userDetails != null`
  narrows the entire nested object. With a flat DTO, checking
  `stakeholder.type === 'user'` does *not* narrow individual fields —
  `emailAddress` remains `string | null` and requires `!` assertions or casts.
- **One null boundary instead of many.** The null check happens at the nested
  object level, not per-field. Inside the nested type, fields are non-null and
  well-typed.
- **Angular templates use `?.` naturally.** `stakeholder.userDetails?.email`
  renders nothing when null — no explicit `*ngIf` or ternary needed for each
  field in list views.
- **Editors receive strongly-typed data.** A user-stakeholder editor component
  receives `UserStakeholderDetails` as input — no bag of nullable fields to
  filter through.

**When to apply:** Any entity with inheritance or subtypes that cross the API
boundary with different field sets. Input DTOs can remain separate per subtype
since create/edit flows are inherently different.

**Java side:** Use `@JsonInclude(JsonInclude.Include.NON_NULL)` on the outer
record so the null nested object is omitted from JSON entirely.
