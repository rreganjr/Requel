# #606 UI library spike findings

[GitHub issue #606](https://github.com/rreganjr/Requel/issues/606) · December 21, 2026 · Base `release/2.3` at `66c7ba11`

## Decision

Use **Angular 22 + Optimus UI for Requel 2.3**. Both libraries delivered the same table and picker interactions from the approved designs. Optimus also built the full application and passed its complete frontend test suite, while preserving Requel's existing preset, theme switch, and component contracts. Keep Material as the fallback if Optimus stops keeping pace with Angular or introduces a regression Requel cannot reasonably fix.

## Results

| Check | PrimeNG 21 baseline | Optimus UI 2.2.3 + Angular 22.3.4 | Angular Material 22.3.4 + Angular 22.3.4 |
| --- | --- | --- | --- |
| Installation | Existing Angular 21 lockfile | Repeated a clean `npm ci` from the migrated lockfile using the populated npm cache. No peer override flags. | Installed into a separate worktree using the upgraded app as a fixture host. |
| Build and types | Production build, app and spec type checks passed | Production build, app and spec type checks, and lint passed | The fixture and port of the shared entity selector built. The rest of the fixture host still uses Optimus. |
| Component and accessibility tests | 46 focused tests passed | 1,840 tests passed across 182 files, including existing accessibility specs | All 11 existing picker tests passed after updating teardown to wait for the Material overlay to finish closing. |
| Same-design Chromium proof | 5 of 6 | 6 of 6 | 6 of 6 |

The browser proof used the same sample issues and real Angular components in both lanes. It checked search, sorting, paging and row actions, expansion with selection and keyboard focus preserved, picker search and type filters, keyboard selection and Escape, the dark picker with an emerald accent and axe checks, and the 390px table and dialog layouts. The proof used local fixture services. The Spring-backed Playwright suite and a full visual review of the migrated application remain release checks.

## What changed in each lane

| Work | Optimus | Material |
| --- | --- | --- |
| Dependencies | Ran the PrimeNG 21 migration on the Angular 21-compatible Optimus line, then moved Angular and Optimus to their 22-compatible versions together. The first update warned about the outgoing PrimeNG peers during resolution. A fresh install of the final lockfile succeeded without those peer warnings. | Installed Material into the same Angular 22 fixture host. A full Material migration would replace Optimus across the app and move Requel's remaining theme aliases to the Material or Requel token layer. |
| Theming | Reused Requel's Aura preset, `definePreset`, `updatePrimaryPalette`, dark selector, and `--p-*` tokens. The icon package moved to `@openng/icons`. | Mapped the dialog, table, and button appearance to Material 3 tokens. The Material accent needed an explicit mapping from Requel's selected palette and theme. The fixture still inherits surrounding Requel styles from the host. |
| Templates and behavior | The schematic preserved the reusable table, dialog, and input APIs used by the app. The shared picker needed a small focus-return adjustment after selection. The same issue reproduced on PrimeNG, while Escape worked in both. | Rebuilt the existing picker view around `MatDialog`, `MatTable`, `MatSort`, `MatSelect`, and `MatPaginator`, preserving its inputs, outputs, and entity loaders. Material restored picker focus after selection. The table proof owns its filtering, paging state, selection state, and expanded row content. |
| Regression cleanup | The schematic flagged 98 residual references in 45 files. Most were prose or comments. Three theme-test mock paths and the ESLint rule were real follow-ups. Automatic formatting introduced three text assertion failures across two templates. Restoring their original formatting fixed them. A dynamic field-group test needed a reactive host input on Angular 22. | The existing picker tests found asynchronous overlay cleanup in the accessibility test. Waiting for the overlay to detach retained the existing cleanup assertion. Other Material conversions remain unmeasured. |

The terminal reported 7 seconds for the starting install, 2 seconds for adding Optimus 1, 14 seconds for the Angular 22 and Optimus 2 install, and 8 seconds for adding Material. The final Optimus production build finished in 14.1 seconds and its test suite in 19.8 seconds after test bundle generation. The Material fixture builds took 4.2 to 9.5 seconds on the final runs and its picker suite ran in 2.9 seconds after bundle generation. These are command timings; implementation time for theming, templates, and test work was interleaved and was not clocked separately. The sizing difference is supported by the measured scope of the changes, with a full Material port still an estimate.

## Work for the migration ticket

1. Apply the verified Angular 22 and Optimus package path and keep the Requel theme and icons. Review required Angular CLI migrations and validate the supported Node version in CI and the Maven frontend build.
2. Keep template formatting changes out of the migration where possible. Update real residual imports and mocks, carry over the shared picker focus fix, and update the remaining Playwright locators that depend on library markup.
3. Run a clean install, the full build and frontend tests, and the backend-backed UI suite against an isolated test instance. Verify account forms, sidebar overlays, import dialogs, and representative tables in the visual review.
4. Start Browse and Find (#632) after the migration. Use the shared Requel table and form components for the redesigned pages, including the inline Open Issues discussion in #622.

## Evidence

The disposable worktrees, dependency setup, fixture sources, logs, and screenshots are under `tmp/606-primeng-spike/`. The screenshot pairs are `results/optimus/table-light.png` and `results/material/table-light.png` for the inline table, and `results/optimus/picker-dark-emerald.png` and `results/material/picker-dark-emerald.png` for the themed picker. Each candidate also has narrow-layout screenshots and a `browser-results.json` test summary.
