# Proposal: the UI component library after PrimeNG went commercial

https://github.com/rreganjr/Requel/issues/606

Status: reviewed 2026-12-13 (decisions below). Written against `release/2.2` (`2.2.0-dev`); the
work is scheduled for 2.3, starting with the spike issue above.

## Summary

- **PrimeNG 21 is the last MIT release.** PrimeTek archived the PrimeNG and PrimeUIX repos at the
  end of June 2026; v22 and later ship under a proprietary "PrimeUI" license (free Community tier
  with eligibility checks, paid Commercial tier). Everything we have installed today is MIT and
  stays MIT: `primeng` 21.1.10, `@primeuix/*`, `primeicons` 7.0.0.
- **Nothing forces a move yet.** Angular 21 is in LTS until **June 2027**. Angular 22 (June 2026)
  is supported until June 2028, and Angular 23 is not due until June 2027 (Angular moved to one
  major a year). We can stay on Angular 21 + PrimeNG 21 for about six more months.
- **PrimeNG 22 under the Community license is a bad fit for Requel** (GPL-3.0, public repo,
  outside contributors, published Docker image). See "Option B".
- **Yes, we can fork.** v21 is MIT; the archived repo is still forkable. Three community forks
  already exist. The strongest is **Optimus UI** (`@openng/optimus-ui`), a drop-in continuation of
  PrimeNG 21 whose 2.2.1 release targets Angular `^22.3`, with a `migrate-from-primeng` schematic.
- **Recommendation:** (1) in 2.2, insulate the app from the library (thin wrappers for
  toast/confirm, an eslint rule plus a written rule against new direct PrimeNG use); (2) a spike
  that tries Optimus on Angular 22 *and* moves one component to Angular Material, so both paths
  have a measured cost; (3) in 2.3, upgrade to Angular 22 and move to Optimus UI (or Material, if
  the spike says so); (4) keep Material as the fallback if Optimus stalls, with the tripwires
  below.

## Decisions (2026-12-13)

1. **Angular 22 + Optimus goes in 2.3**, not 2.2. Still well inside Angular 21's LTS (June 2027).
2. **Both an eslint rule and a written rule** for keeping PrimeNG out of feature code. The written
   rule goes in `doc/ui/SHARED_UI_COMPONENTS.md` §4 (adoption guidelines).
3. **The spike includes moving one component to Angular Material**, to replace the 13-21 point
   guess for option E with a number extrapolated from real work.
4. **Icons move from `primeicons` to `@openng/icons` in the 2.3 ticket.** It is a pure rename, see
   "Icons" below.
5. **One spike ticket** covering both the Optimus half and the Material half.
6. **The 2.2 insulation ticket is in progress** (separate session) and does not take on the e2e
   locators. Moving the ~13 e2e files off PrimeNG tags (`p-select`, `p-password`, `p-table`,
   `p-message`, `p-dialog`) to roles and labels is done afterwards by updating the e2e tickets.

## What changed

| | v21 and earlier | v22 and later |
| --- | --- | --- |
| License | MIT, permanently (not retroactive) | PrimeUI license: Community (free) or Commercial (per developer) |
| Source | GitHub, now archived read-only | closed; no public repo |
| License key | none | required; a missing/expired key may show a license notice in the app |
| Theming engine (`@primeuix/*`) | MIT, archived | moved with v22 |
| Fixes | none any more (repo archived) | PrimeTek only |

Community tier, from PrimeTek's license summary:

- Individuals qualify; organizations only with <5 developers, <10 employees, <$1M revenue,
  <$3M outside funding. At most 4 seats. Renewed yearly by re-confirming eligibility.
- The key may sit in the built bundle, but may not be published for others to use.
- You may not redistribute the library so others can build with it (needs an OEM license).
- Mixed messages on open source: the LICENSE.md in the v22 package says non-commercial OSS
  projects qualify; the Community license page says there is no separate OSS program and points
  OSS projects at the MIT v21 instead.

## Our exposure (measured in `requel-angular/src`)

| What | Count |
| --- | --- |
| Non-spec files importing `primeng/*` | 80 (+43 specs) |
| PrimeNG modules imported | 26 |
| `<p-button>` | 197 |
| `pInputText` / `pTextarea` | 60 / 22 |
| `<p-select>` / `<p-checkbox>` / `<p-dialog>` / `<p-table>` | 33 / 15 / 11 / 10 |
| `MessageService` / `ConfirmationService` references | 125 / 85 (13 files inject them) |
| `TreeNode` / `MenuItem` references | 23 / 6 |
| Distinct `--p-*` CSS variables used | 40, across 59 files |
| Distinct `pi pi-*` icons | 69 |
| Theme code on `@primeuix/themes` (`definePreset`, Aura, `updatePrimaryPalette`) | `theme/requel-preset.ts` (271 lines), `theme/primary-palettes.ts`, `core/theme.service.ts` |
| e2e files with PrimeNG-coupled locators (`p-select`, `p-password`, `p-table`, `p-message`, `p-dialog`, ...) | ~13 of 58 |

Low-use modules (1-3 files each): tree, menu, tabs, accordion, toast, autocomplete,
multiselect, inputnumber, toggleswitch, selectbutton, badge, tooltip, password, iconfield.

Already insulated: `shared/app-data-table`, `app-field`, `app-field-group`, `app-form-wizard`,
`entity-selector-dialog`, `scenario-selector-dialog`. Not insulated: buttons, inputs, selects,
toast and confirm are used directly in feature code.

## Options

### A. Stay on Angular 21 + PrimeNG 21 (defer)

- Cost: 0 now.
- Good until Angular 21 LTS ends (June 2027). No PrimeNG fixes in the meantime, but there were
  none coming anyway.
- Doesn't get us Angular 22 (stable Signal Forms, Angular Aria, zoneless/OnPush defaults) or drop
  the `glob` override in `package.json`, which waits on CLI 22.
- PrimeNG 21's peer deps are `@angular/*` `^21`, so it won't install cleanly on Angular 22
  without `overrides`/`--legacy-peer-deps`, and nobody will fix what breaks. Not a real bridge.

**Verdict:** right for the next few months, not past mid-2027.

### B. PrimeNG 22 under the Community license

- Cost: a normal major upgrade (~1-2 points) plus a license key in CI.
- Problems for this project specifically:
  1. **GPL-3.0.** Requel is GPLv3 and we publish a Docker image. Shipping a proprietary,
     non-redistributable library inside the built app conflicts with the GPL's terms for the
     combined work. (I'm not a lawyer; it's the kind of conflict to avoid rather than argue.)
  2. **Public repo.** The key can't be published, so it can't be committed. Every contributor
     and every fork building from source either gets their own key or sees the license notice.
  3. **Seat cap and yearly re-confirmation** for an open-ended set of contributors.
  4. **Eligibility is unclear** for OSS (the two PrimeTek documents disagree).
  5. Lock-in deepens: no source, no forks, terms can change again.

**Verdict:** no.

### C. Optimus UI, the OpenNG community fork (recommended for Angular 22)

- MIT, forked from PrimeNG 21 with history; no paid tier planned. Same `p-*` selectors and API.
- npm `@openng/optimus-ui` 2.2.1 (latest), peer `@angular/*` `^22.3`; a `v1-lts` line (1.0.x) for
  Angular 21. The roadmap says v1 (Angular 21) and v2 (Angular 22) have shipped. The theming
  engine is forked too (`-styled`, `-styles`, `-utils`, `-motion`, `-themes` with Aura/Lara/
  Nora/Material presets). Icons: `@openng/icons`, see "Icons" below.
- Migration: `npm install @openng/optimus-ui@2` then
  `ng generate @openng/optimus-ui:migrate-from-primeng`, which swaps packages, rewrites imports
  and reports what it couldn't change, with file and line.
- Cost: ~3 points with the Angular 22 upgrade: schematic, port `requel-preset.ts` /
  `primary-palettes.ts` / `theme.service.ts` to the forked theme package, full verify gate, e2e.
- Risks:
  - Young project: two npm maintainers, ~800 stars, 900+ inherited open issues, no published
    support policy and nothing yet about Angular 23.
  - Not checked yet: whether `@openng/optimus-ui-themes` exports `definePreset` and
    `updatePrimaryPalette` with the same signatures, and whether the `--p-*` variable names
    are unchanged (we use 40 of them). The spike below answers both.
- Reversible: as reversible as PrimeNG is today, and the facade work in step 1 makes it cheaper.

Other forks, considered and passed over:
- **angulux** (`anguless-com/angulux`): curated fork of 21.1.9 for Angular 22; says outright it
  is not a drop-in replacement.
- **primus** (`kinleyrabgay/primus`): shadcn-style, copy-into-your-repo source with PrimeUIX
  vendored in. One person's project; we would own the copied code.

### Icons: `primeicons` -> `@openng/icons`

`primeicons` 7.0.0 is MIT and its repo is archived like PrimeNG's, so it will never get another
icon or fix. `@openng/icons` 1.0.0 (MIT, July 2026, same two maintainers as Optimus) is its
continuation. Checked by unpacking both tarballs:

- Same 314 `.pi-*` classes, none added or removed, and every glyph codepoint identical.
- The woff2/woff/ttf/eot font files are byte-identical; only the files and the `font-family`
  (`primeicons` -> `openng-icons`) are renamed.
- All 74 icons we use (in 90 files) are in both.

Impact on Requel:

- `package.json`: drop `primeicons`, add `@openng/icons@^1.0.0`.
- `src/styles.scss` line 1: `@use "primeicons/primeicons.css";` ->
  `@use "@openng/icons/openng-icons.css";`.
- No template, spec or e2e change. Nothing in `src` or `e2e` names the `primeicons` font-family.
- No visual change. Optimus components don't need it (they draw their own SVG icons), so it is
  independent of the library choice. Under option E it stays too: Material doesn't force Material
  Symbols.
- Cost: minutes. Benefit today: none (no new icons yet), but it puts us on the maintained line.
  It rides in the 2.3 ticket, not a ticket of its own.

### D. Our own fork of PrimeNG 21

- MIT allows it (keep the copyright notices). Two ways: fork the whole repo, or vendor only the
  26 modules we use, plus `@primeuix/styled`/`styles`/`utils`, into the tree.
- Cost: ~5-8 points up front, then every Angular major and every bug is ours, on code we didn't
  write. It's what Optimus is already doing, with more hands.

**Verdict:** only if Optimus dies, and even then Material (E) is probably the better use of the
effort.

### E. Replace with Angular Material (+ CDK, which we already depend on)

- Google-maintained, released in lockstep with Angular. The longest-lived option.
- Mapping: button, input, select/multiselect (`mat-select`), checkbox, dialog (`MatDialog`),
  table (`mat-table` + `matSort`; no built-in filter row), tree (`mat-tree`), menu, tabs,
  accordion (`mat-expansion-panel`), autocomplete, slide-toggle, button-toggle, badge, tooltip,
  snackbar (one at a time, unlike PrimeNG's toast stack). No confirm-dialog or password
  component: those become our own small components on `MatDialog`/`matInput`.
- Theming: rewrite the preset as Material 3 tokens; the `--p-*` uses become `--mat-sys-*` or
  our own `--rq-*`. The look changes, so the #519 UI walk needs re-running.
- Icons: keep `primeicons` 7.0.0 (MIT) or move to `@openng/icons`; switching to Material
  Symbols is optional.
- Cost: ~13-21 points (80 files, every template, 43 specs, ~13 e2e files, the theme), done in
  slices by component type.

**Verdict:** the fallback if C fails a tripwire. Too much to do now with no forcing date.

### F. spartan/ui

- 1.0 in June 2026; headless `@spartan-ng/brain` plus copy-in `helm` styles (shadcn-style);
  supports the two latest Angular majors.
- The helm layer assumes Tailwind, which we don't use. Same rewrite cost as E plus adopting
  Tailwind, and a smaller project behind it.

**Verdict:** no.

### G. Angular Aria (headless, stable in Angular 22) + our own styled components

- First-party `@angular/aria` directives handle ARIA, keyboard and focus; we write the markup and
  CSS on our existing `--rq-*` tokens. Zero third-party UI dependency.
- Cost: the largest, ~21-34 points: we'd build the table, tree, select, dialog and toast
  ourselves.

**Verdict:** not as a migration. Worth using for any *new* custom widget from Angular 22 on, so
the PrimeNG footprint shrinks rather than grows.

## Recommendation

1. **2.2: insulate (one ticket, ~2-3 points).**
   - `NotifyService` and `ConfirmService` facades over `MessageService`/`ConfirmationService`;
     the 13 injecting files and their specs move to them. That's 210 references down to two
     files.
   - **eslint rule:** `no-restricted-imports` in `eslint.config.mjs` for `primeng/table`,
     `primeng/tree`, `primeng/toast`, `primeng/confirmdialog`, `primeng/api`'s `MessageService`/
     `ConfirmationService` (via `importNames`), applied to everything outside `src/app/shared/`
     and `src/app/core/`. Specs exempt. The message names the wrapper to use instead.
   - **Written rule:** a new subsection in `doc/ui/SHARED_UI_COMPONENTS.md` §4: feature code
     reaches PrimeNG only through `shared/` wrappers or the facades, with the reason (PrimeNG is a
     dead upstream; this proposal) and the list the eslint rule enforces. Basic controls
     (`p-button`, `pInputText`, `p-select`, `p-checkbox`) stay allowed in features for now:
     wrapping 300+ uses is a migration, not insulation.
   - Pin `primeng` to `~21.1.10` and record in `package.json` `//overrides` why it stops at 21.
   - Optional while in there: e2e locators by role/label instead of `p-select`/`p-password` tags.
2. **Spike (~2 days, a 2.3 ticket ahead of the upgrade; throwaway branches, the output is a
   findings doc in `doc/work/2.3/`).**
   - **Optimus half (~½-1 day):** Angular 22 + `@openng/optimus-ui@2`, run the schematic, port
     the preset, `tsc`, `ng build`, unit suite, a local e2e run. Answers the open questions
     under C.
   - **Material half (~1 day):** move `shared/entity-selector-dialog.ts` to Angular Material
     (`MatDialog`, `mat-table` + `matSort`, `mat-select`, `matInput` with a prefix icon) and
     its spec and a11y spec. It's the best single sample: 255 lines, one of the hardest
     PrimeNG pieces (table with sorting and row selection) in a dialog, with the search field,
     select and buttons, and 8 callers whose e2e exercise it. Also stand up a Material 3 theme
     mapped from `requel-preset.ts` (light/dark, primary palette switch), since that is a fixed
     cost of option E whatever gets migrated first. Record the hours separately for theme setup,
     the component, its specs and the e2e locators, then extrapolate per component type over
     the counts in "Our exposure" to re-size option E.
   - **Exit:** if Optimus works, the 2.3 ticket plans C; if it doesn't, or E turns out to cost
     much less than the guess, the ticket plans E. Either way the decision is made on numbers.
3. **Angular 22 upgrade + Optimus + `@openng/icons` (one ticket, ~3 points plus the Angular
   upgrade itself), in 2.3, and in any case before June 2027.** One PR, per house rules.
4. **Tripwires that trigger E (Material):** Optimus has no release supporting Angular 23 within
   ~3 months of Angular 23 shipping (~Sept 2027); or it goes 6 months without a release; or a
   security issue in a component we use goes unfixed for a month.

## Open questions

None open as of 2026-12-13.

## Sources

- PrimeNG 22 LICENSE.md: https://app.unpkg.com/primeng@22.0.0/files/LICENSE.md
- PrimeUI Community license summary: https://primeui.dev/licenses/community
- Optimus UI: https://github.com/openng-org/optimus-ui, roadmap https://optimus.openng.org/roadmap,
  npm https://registry.npmjs.org/@openng/optimus-ui/2.2.1
- OpenNG icons: https://github.com/openng-org/icons, npm https://registry.npmjs.org/@openng/icons
  (tarballs of `@openng/icons@1.0.0` and `primeicons@7.0.0` compared directly: class list,
  codepoints, font hashes)
- angulux: https://github.com/anguless-com/angulux; primus: https://github.com/kinleyrabgay/primus
- Angular release/support schedule: https://angular.dev/reference/releases
- Angular Aria: https://angular.dev/guide/aria/overview
- spartan/ui version support: https://spartan.ng/documentation/version-support
- Installed licenses checked in `requel-angular/node_modules` (primeng 21.1.10 LICENSE.md: MIT
  community section; `@primeuix/*` and `primeicons`: MIT).
