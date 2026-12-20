# #552 Bring requel-angular current on Angular 21 and PrimeNG 21, and clear npm audit — plan

https://github.com/rreganjr/Requel/issues/552

## Summary

The ticket asks for Angular 22 and PrimeNG 22. That upgrade is not taken here.

- **PrimeNG 22 is no longer MIT.** From 22 on it is part of PrimeTek's "PrimeUI", under a
  commercial license:
  - a license key is required, and the app shows a notice without one;
  - redistributing it as a component library is restricted.

  Non-commercial open-source projects qualify for the free Community license, but it is renewed
  each year. PrimeNG 21.1.x is still MIT.
- **PrimeNG 21 needs Angular 21** (`@angular/core ^21.0.7`), so Requel stays on Angular 21.
  Angular 21 is on long-term support until June 2027.
- **Angular 22 would also need TypeScript 6.0:** `@angular/build` 22 asks for `>=6.0 <6.1`.

So this ticket brings everything current within 21 instead:
- the latest Angular 21.2 and PrimeNG 21.1;
- `npm audit` clean;
- `@angular/animations` removed (it is deprecated, and PrimeNG 21 no longer uses it).

## Locked decisions (review)

- **Stay on Angular 21 and PrimeNG 21.** Angular 22 waits for a decision on the component
  library, to be made before 21's long-term support ends in June 2027.
- `primeng` is pinned to `~21.1.10`, so no install ever reaches for 22. The `//overrides` note
  says why.
- The issue's title and body are updated to the new scope (in the hand-over block).

## What changes

`requel-angular/package.json` and `package-lock.json`, through `ng update @angular/core@21
@angular/cli@21 @angular/cdk@21` and `npm install primeng@^21.1.10`:

| Package | From | To |
|---|---|---|
| `@angular/*` (core, common, compiler, forms, platform-browser, router, compiler-cli) | 21.2.25 | 21.2.27 |
| `@angular/build`, `@angular/cli` | 21.2.29, 21.2.28 | 21.2.33 |
| `@angular/cdk` | 21.2.14 | 21.2.14 (already current) |
| `primeng` | ^21.1.3 | ~21.1.10 (pinned to 21) |
| `@angular/animations` | 21.2.25 | removed |

### npm audit

`npm audit` on `release/2.2` reports 6 findings (1 low, 4 moderate, 1 high), all in build and CLI
tooling. None of it ships in the app.

| Finding | Path | Fix |
|---|---|---|
| `minimatch` 11.0.6 to 11.0.9 (low) | eslint, typescript-eslint, the CLI's ignore-walk and @tufjs/models | `npm audit fix` takes it to 11.0.13. The #493 overrides for ignore-walk and @tufjs/models are still needed (both still ask for minimatch ^10) and move to ^11.0.13 |
| `css-what` up to 8.0.0 (moderate, 4 entries with css-select, beasties and @angular/build) | `@angular/build` 21 → beasties 0.4.1, the critical-CSS inliner in the prod build | Override `beasties` to ^0.5.7, the version Angular 22's build uses (css-what 8.1). The prod build was checked: critical CSS is still inlined |
| `tar` up to 8.0.1 (high) | `@angular/cli` 21 → pacote 21.5.1 → tar 7, and node-gyp | Override `tar` to ^8.1.8. There is no fixed 7.x. tar 8 breaks `pacote.extract`, but the CLI uses pacote only to read package metadata, and `ng update` was checked to still work |

The `glob` override from #548 stays: CLI 21 still uses pacote 21.5.1. The `//overrides` note in
`package.json` is updated with a line for each override and when it can go:
- `tar` and `beasties` go when Angular moves to 22;
- the `minimatch` overrides go when ignore-walk and @tufjs/models ask for ^11 themselves.

### `@angular/animations`

Angular deprecated the animations package; components use native CSS `animate.enter` and
`animate.leave` instead. Nothing in Requel uses Angular animations, and neither does PrimeNG 21.

- `app.config.ts`: drop `provideAnimationsAsync()`.
- 110 spec files: drop `provideNoopAnimations()` and its import. This is a mechanical removal; a
  `providers` array left empty is removed too.
- `@angular/animations` comes out of `package.json`. `@angular/platform-browser` still lists it
  as an optional peer, so it stays in the lock.

`@testing-library/angular` 19.5 → 19.7 (it supports Angular >=21) is taken in the same pass.
The minimatch overrides move from ^11.0.1 to ^11.0.13.

## Step-by-step

1. `ng update` and `npm install` as above, then `npm audit fix`, then the two new overrides.
2. Rewrite the `//overrides` note.
3. Remove `provideAnimationsAsync` and `provideNoopAnimations`.
4. Run the gates below, plus a prod build to check the beasties override.
5. Hand-check the main pages in the dev server against the jar. PrimeNG 21.1.3 → 21.1.10 is patch
   releases, so no visual change is expected. Check:
   - the project list;
   - a project's overview, goals table, story editor and use-case editor;
   - the glossary;
   - the assistant panel;
   - a dialog and a toast.

## Test plan

- `npm ls --all` clean; `npm audit` reports 0.
- `npm run lint`; `npx tsc -p tsconfig.app.json --noEmit`, `tsconfig.spec.json` and `tsconfig.e2e.json`.
- `npx ng build --configuration development` and `npx ng build`.
- `CI=1 npm test -- --watch=false`: the whole unit suite.
- e2e in CI. A dialog, menu or toast that relied on the animation provider would show there.
- `mvn clean verify`, since the jar bundles the Angular build.

## Out of scope

- Angular 22, PrimeNG 22 and TypeScript 6.
- Replacing PrimeNG.

## Risks

- **A PrimeNG component that still needs the animations provider.** None of PrimeNG 21.1.10's
  bundles imports `@angular/animations`. If one did, it would throw at runtime. The unit suite
  renders most components without the provider, and e2e drives the rest.
- **beasties 0.5 under `@angular/build` 21.** If its API changed, the prod build fails. The build
  was checked, and its output still has the inlined critical CSS.
- **tar 8 under pacote.** A CLI path that unpacks a tarball would fail; `ng add` of a tarball is
  one. Requel never does that, and this is noted in `//overrides`.

## AC mapping

| AC (rescoped) | Where |
|---|---|
| Latest Angular 21.2 and PrimeNG 21.1 | `package.json`, lock |
| `npm ls --all` and `npm audit` clean | test plan |
| Lint, typechecks, dev and prod builds, unit suite, e2e pass | verify script, CI |
| `@angular/animations` deprecation handled | `app.config.ts`, specs, `package.json` |
| A hands-on pass of the main pages | step 5 |
