# Frontend: `requel-angular/`

Read this before you change the Angular app or its unit tests. The root `CLAUDE.md` applies too. For
Playwright, read `requel-angular/e2e/CLAUDE.md`.

`mvn package` builds the app into the jar, which serves it at `/`.

## Before you build or change a screen

1. **`doc/ui/SHARED_UI_COMPONENTS.md`:** "Component inventory" lists the shared components,
   "Adoption guidelines" says which one replaces which hand-written markup, and "Worked examples"
   names the list page and the editor to copy.
2. **`doc/ui/UI_DESIGN_GUIDE.md`,** only the section you need: layout, colour, type, spacing.
3. **The mockup on the issue,** if there is one. If it shows only one screen width, ask what the others
   should look like before you build. Check the result against it before you hand over.

Look for a component in this order: **a shared one in `src/app/shared/`, then Optimus UI, then your
own.** Optimus UI is a fork of PrimeNG, so what you remember of PrimeNG may be wrong. Read the
installed types first:

```bash
ls node_modules/@openng/optimus-ui/types/
less node_modules/@openng/optimus-ui/types/openng-optimus-ui-<name>.d.ts
```

If Optimus UI does most of what you need, build on it. Don't write your own because one feature is
missing.

## Rules

- **Layers:** `features/` holds the screens, `core/` the services and guards, and `shared/` the parts
  several screens use.
- **A new shared component emits, and the page sends the command.** It doesn't import a domain service.
  The exceptions are the "Domain sections" in the component inventory, such as annotations and tags, and
  the two selector dialogs.
- **Commands go through `CommandService`.** Pages use a service in `core/`, not `HttpClient`.
  `project-workspace.ts` and `open-issues.ts` don't: don't copy them.
- **Standalone, `OnPush`, signals.** The app runs without zone.js, so a timer or callback that
  changes the screen must write a signal.
- **Theme tokens only** (`--rq-*`, `--p-*`), no colour values. `no-hard-coded-colours.spec.ts` checks.
- **Text gets its size and weight from a class in `styles.scss`,** such as `rq-heading` or `rq-label`.
  `UI_DESIGN_GUIDE.md`, section 6, says which is for what. Where a class can't be used, read a `--rq-*`
  token. `no-hand-set-text.spec.ts` checks.
- **Use a shared class instead of copying its styles.** A component's own rule keeps only what is
  different, such as the gap. "Shared page styles" in `SHARED_UI_COMPONENTS.md` lists them, and
  `no-copied-styles.spec.ts` checks.
- **Import Optimus UI by component** (`@openng/optimus-ui/button`), never the whole package. Lint
  checks.
- **Every control a test needs has a `data-testid`,** and a shared component passes it through to the
  real element.
- **Accessibility is part of done:** a name on every icon-only button, real modals through
  `p-dialog`, and status changes announced through `AnnouncerService`.
- **A new runtime dependency needs the developer's yes** (`doc/ui/BUNDLE_AND_DEPENDENCIES.md`).

## Unit tests

- Vitest, next to the code as `<name>.spec.ts`. It watches by default, so always run it once:

  ```bash
  CI=1 npx ng test --watch=false --include='src/app/**/<name>.spec.ts'
  CI=1 npm test -- --watch=false
  ```

- A new or changed shared component also gets a `<name>.a11y.spec.ts` that calls
  `expectNoAxeViolations` from `shared/testing/a11y.ts`.
- Type your mocks. Older specs use `any`: don't copy that.
- Unit tests don't catch a broken route or a locator that no longer matches. Playwright does.

## When you change a component

Update its row in `doc/ui/SHARED_UI_COMPONENTS.md` in the same PR, and search `e2e/` for its test
ids and visible text before you rename either.
