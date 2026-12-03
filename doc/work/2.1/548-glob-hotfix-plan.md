# #548 — Hotfix: glob and cross-spawn alerts in requel-angular dev tooling

https://github.com/rreganjr/Requel/issues/548

Hotfix branch `548-glob-hotfix` from `origin/master` (at 2.1.0 and #494), PR to `master`, then
forward-merged into `release/2.2`. Milestone `v2.1.1`, but **no release**: nothing users run changes.

## Summary

1. **glob 13.0.6** (Dependabot alert 218, GHSA-qxr8-q827-836c; affected >= 13.0.5, <= 14.0.5,
   patched 14.0.6): `ignore` patterns skip the `braceExpandMax` limit that `pattern` gets, so a
   crafted ignore pattern burns CPU (minimatch globparts amplification). It comes in only through
   @angular/cli 21: the CLI pins `pacote` 21.5.1, whose `cacache` 20 and `@npmcli/package-json` 7
   ask for `glob ^13`. There is no fixed 13.x (13.0.7 is the last), and even pacote 21.5.3 keeps
   those ranges, so Dependabot can't update it.
2. **cross-spawn 7.0.6** (`npm audit`, GHSA-ghv9-86vm-4v8m; affected >= 7.0.0 < 7.1.0): command
   injection when spawning batch files on Windows. eslint (`^7.0.6`) and the MCP SDK (`^7.0.5`)
   already accept 7.1.x, so it's a lockfile-only update.

Neither is in the production bundle, the jar or the image: the production build from this branch
is byte-identical to the one from `master` (checked with `diff -r` of `dist/`).

## Locked decisions (2026-12-01)

1. **Hotfix on `master`, no release** (Ron), as #493. No version bump, no tag, no jar or Docker
   rebuild. Dependabot measures `master`, so the alert closes when the PR merges; `master` is then
   merged forward into `release/2.2`.
2. **A top-level `glob ^14.0.7` override.** glob appears only under pacote, so the top-level entry
   touches nothing else. A scoped `pacote > glob` override was tried first: npm hoists glob to the
   root, and `npm ls` then reports it invalid.
3. **Drop #493's `glob > minimatch` override.** glob 14 asks for `minimatch ^11.0.5` itself, which
   is what the #493 note said to wait for. The `ignore-walk` and `@tufjs/models` entries stay.
4. **Angular 22 is the real fix**, as its own 2.2 ticket (out of scope here): CLI 22 no longer uses pacote, so glob
   leaves this path and the override goes. The `//overrides` note says so.

## Changes

requel-angular
- `package.json`: `overrides.glob` becomes `^14.0.7` (was `{ "minimatch": "^11.0.1" }`); the
  `//overrides` note updated.
- `package-lock.json`: glob 13.0.6 -> 14.0.7, path-scurry 2.0.2 -> 3.0.3 (glob 14's), cross-spawn
  7.0.6 -> 7.1.2.

## Risks

- **pacote's cacache and @npmcli/package-json run on glob 14, a major they don't ask for.** They
  are used by `ng add`/`ng update`, which builds and tests don't exercise. glob 14's API matches 13
  apart from type tightening, a new `normalize` option and the removed `debug` option (neither
  caller passes it); cacache 21 and @npmcli/package-json 8 run on `glob ^14.0.3`. A smoke run of
  `pacote.extract` into a cache, `cacache.verify` and `PackageJson.normalize` passes, and so does
  `ng version`.

## Test plan

No backend change, so no Maven verify.

- `npm ci` from the new lockfile; `npm ls --all` exits 0 with nothing invalid; glob 14.0.7,
  path-scurry 3.0.3 and cross-spawn 7.1.2 are the only copies; `npm audit`: 0 vulnerabilities.
- `npm run lint`, `tsc` (app and spec), `ng build --configuration development`, `ng build`.
- Production `dist/` identical to `master`'s.
- Full Vitest suite: 134 files, 1353 tests pass.
- Smoke: `pacote.extract` + `cacache.verify` + `PackageJson.normalize`, and `ng version`.
- CI, e2e included.

## AC mapping

| AC | Covered by |
|---|---|
| No glob below 14.0.6 and no cross-spawn below 7.1.0 in the lockfile | `npm ls`, `npm audit` |
| `npm ci`, lint, unit suite, dev and prod builds pass | local run, CI |
| Production bundle unchanged | `diff -r dist/` |
| CI green, e2e included | CI |
| Alert 218 closes after the merge | Dependabot, after merge |
