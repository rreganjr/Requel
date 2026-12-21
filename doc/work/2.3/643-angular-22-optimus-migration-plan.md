# #643 Angular 22 and Optimus UI migration plan

Delivery issue [#643](https://github.com/rreganjr/Requel/issues/643). Target **v2.3**. Base the implementation branch on `release/2.3` and land the migration in one PR. This implements the decision from [#606](https://github.com/rreganjr/Requel/issues/606).

## Scope and decisions

Upgrade the existing Requel Angular frontend to Angular 22 and replace PrimeNG 21 with Optimus UI 2, including the OpenNG theme and icon packages. Preserve the current production routes, permissions, service contracts, and user flows. Keep Requel's appearance and public shared-component APIs usable by the page redesigns. Browse and Find (#632) adopts the migrated shared components, and #622 owns shipping the new inline Open Issues discussion.

Start with the versions verified in #606. The spike built Angular framework and CDK **22.3.4**, CLI and build **22.3.2**, TypeScript **6.0.3**, Optimus and its themes **2.2.3**, and OpenNG icons **1.0.0**. It passed **1,840 frontend tests** and all six Chromium fixture checks. The Spring-backed Playwright suite and the visual review of the packaged app are delivery gates.

Use the spike artifacts in `tmp/606-primeng-spike/` as references. Reapply the migration to a fresh issue branch and retain only the dependency, integration, and verification changes needed to ship it. The Material comparison, fixture application, and screenshots remain spike evidence.

## 1. Upgrade the dependency graph and tooling

1. Capture the current `release/2.3` frontend build and test baseline. Use the exact Node and npm versions from the build environment when recording install results. Angular 22's supported Node 22 line starts at **22.22.3**, which the Maven frontend plugin already pins. Check the versions used by the GitHub CI, release, and container jobs against the same requirement. Those three workflows set `node-version: "22"`, which floats. Pin them to the Maven plugin's patch level, or confirm the runner resolves 22.22.3 or later.
2. Run the [OpenNG migration schematic](https://v1.optimus.openng.org/migration/primeng) with Optimus 1 on the Angular 21 checkout, as tested in #606. Complete the PrimeNG removal in that compatible dependency graph so the later install starts without the outgoing PrimeNG peers. Review the schematic report and keep the source's original formatting where the schematic only reformatted it.
3. Advance Angular framework, CDK, CLI/build, and TypeScript together with the compatible Optimus 2 and theme package. Review the [Angular 22 upgrade guidance](https://angular.dev/update-guide) and run the applicable Angular CLI migrations. Regenerate the npm lockfile with normal peer checks. Verify that a clean `npm ci` installs the final graph without forced peers and that PrimeNG, PrimeUIX themes, and PrimeIcons are absent from the resolved tree.
4. Inspect the actual dependency paths behind the existing `glob`, `minimatch`, `tar`, and `beasties` overrides. Remove or adjust each override only after a clean resolution confirms it is redundant or its underlying package has changed. Record the reason for any retained override and confirm the affected build paths still work.

Angular toolchain references are the [version compatibility table](https://angular.dev/reference/versions) and the [CLI update reference](https://angular.dev/cli/update).

## 2. Migrate the Requel integration

- Wire `provideOptimus` in the application configuration. Move the Aura preset and the `definePreset` and `updatePrimaryPalette` imports to the OpenNG theme package. Verify `.rq-dark`, the light/dark/system modes, saved appearance preferences, primary palette changes, and the `--p-*` and `--rq-*` tokens that Requel consumes.
- Load the OpenNG icon stylesheet in `styles.scss`. Keep the existing `pi` glyph classes and verify that the font assets are packaged and load in the browser.
- Inspect TypeScript imports, Sass, test mocks, and lint configuration for functional PrimeNG references the schematic misses. Update the theme mocks and the rule that enforces per-component imports. Update the existing theme and shared-component guidance to name the new packages where it describes the current implementation.
- Retain the public contracts of the shared data table, field, dialog, and selector wrappers. Verify selects and menus inside scrollable windows and dialogs, including the existing overlay placement. Carry forward the focused shared entity-picker repair from the spike. Restore focus to a still-present launch control after selection or dismissal, and keep the existing selected and closed outputs consistent for callers.
- Limit template changes to migration needs. Preserve the original text boundaries in the review status and import review templates. Use the reactive host input in the field-group test so it continues to check that projected rows update on Angular 22.

## 3. Migrate Playwright locators and run the release gates

- Audit the e2e sources for selectors coupled to library DOM. Count them again on the branch: the proposal estimated about 13 files, this plan first said 15, and a grep of `release/2.3` for `p-` element and class selectors finds 20 of the 53 e2e files, before the page objects. Replace affected selectors with accessible roles and names, associated labels, or stable application test IDs when a semantic locator is ambiguous. Preserve behavior assertions and exercise shared page objects through their callers.
- Run `npm ci`, lint, both application and spec type checks, development and production builds, and the full non-watch Angular suite. Run the Maven packaging path to verify frontend build integration and that the application JAR serves the compiled frontend and icon assets. Use the repo's CI jobs to verify the builds that produce release artifacts.
- Run the Spring-backed Playwright suite against an isolated disposable fixture instance. The suite resets test accounts and project fixtures. Include existing flows for sign-in and password changes, sidebar navigation, goal and scenario editors, entity selection, tags, imports, and issue paging and bulk actions.
- Compare the existing UI before and after with the UI review walk. Check light and dark, alternate primary colors, desktop and narrow widths, keyboard focus, dialogs and stacked overlays, required-field and error messages, and dense list tables. Record screenshot differences and distinguish pre-existing issues by reproducing them on the baseline.
- Add the per-ticket verification script as `tmp/643-verify.sh`. Carry forward the #606 checks for the picker and table interactions as migration evidence. The prototype's expanded issue row is exercised in the spike fixture and ships through #622.

## Acceptance mapping

| Area | Delivery evidence |
| --- | --- |
| Dependency graph | A clean install uses Angular 22 and Optimus 2 with the OpenNG themes and icons. Package resolution and the Node setup work in the frontend, Maven, and CI paths. |
| Behavior and appearance | Existing routes and screens remain usable. Appearance settings, overlays, table interactions, icon rendering, and picker focus pass visual and keyboard checks. |
| Regression coverage | Full frontend and backend-backed browser suites pass. Updated selectors use application semantics and cover the same behaviors. |
| Handoff | The implementation PR references #606 and #643. Shared Requel components are ready for #632. |

## Locked decisions

### At review (Ron), December 21, 2026

1. **Node in CI is pinned.** `ci.yml`, `release.yml`, and `container-publish.yml` move from `node-version: "22"` to 22.22.3, the version the Maven frontend plugin pins.
2. **Playwright locators go in this PR.** About 20 of the 53 e2e specs select on PrimeNG markup, so CI fails without them. They move to roles, labels, or stable test IDs.
3. **No visual changes.** Pages look and behave as they do now. The shared list layout ships in #632 and the inline Open Issues row in #622.
4. **A blocking Optimus regression stops the ticket.** Report it. Switching to Angular Material is not decided inside this ticket.
5. **The four `doc/ui` files that name PrimeNG are updated in this PR:** `SHARED_UI_COMPONENTS.md`, `BUNDLE_AND_DEPENDENCIES.md`, `ZONELESS_READINESS.md`, and `UI_DESIGN_GUIDE.md`.
6. **Dependabot PR #604 (minimatch) is settled here,** with the review of the four npm overrides. It is either made redundant and closed, or merged first.
7. **The `pi pi-*` icon classes stay.** They do not break: `@openng/icons` 1.0.0 has the same 314 `.pi-*` classes and glyph codepoints as `primeicons` 7.0.0 and byte-identical font files, with only the package and the `font-family` name changed (#606 proposal, "Icons"). The spike built and tested the app on it.
8. **5 points.**

## Out of scope

- The new list layout, the inline Open Issues discussion, and every page redesign.
- Renaming the `pi pi-*` icon classes or replacing the icon set.
- A move to Angular Material.
- Zoneless change detection and any other Angular 22 feature the upgrade does not require.

## Risks

- **Selector churn in e2e.** The locator pass touches about 20 specs and the page objects. A locator that is changed and also loosened hides a regression, so each rewritten locator keeps its behavior assertion.
- **TypeScript 5.9 to 6.0** can surface new type errors outside the migrated files. Fix them in place and keep the diff to what the compiler requires.
- **The icon font fails to load in the packaged app.** The class names match, but the font files and `font-family` are renamed. Check that the fonts are in the JAR and render in the browser, as section 2 says.
- **Optimus is a young fork.** The tripwires for falling back to Material are in the #606 proposal.

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** Nothing. This is the first delivery ticket of 2.3.
- **Hands off to:** Every redesign builds on it. #632 starts the shared list work from it.
- **Touches:** Frontend, the Maven frontend build, and the CI workflows. No `modules/**` Java change is expected, but the gate still includes the Maven packaging path.
- **Existing Playwright coverage to update in the same PR:** Every spec and page object with library-coupled selectors (see section 3).
- **Still to write before coding:** nothing. The acceptance mapping is above.
