# #614 2.2.0-rc3 acceptance findings — plan

Issue: https://github.com/rreganjr/Requel/issues/614. Release: 2.2 (#520). Branch
`614-rc3-findings` from `release/2.2`. One PR, then rc4.

## Summary

Three findings from the rc3 pass; everything else from #609 checked out on rc3.

| # | Finding | Fix |
|---|---|---|
| 1 | A project issue's `#annotations` link opens the overview at the top | Scroll once the section has rendered |
| 2 | MCP `getDiagram` with a use case name gets the goal-key message | Argument-specific not-found messages for `useCase`, `goal`, `system` |
| 3 | The overview banner counts an all-unchanged import | An `unchanged` count on the import summary; the banner leaves them out |

## Locked decisions

- The 10 domain goals no use case realizes on a fully answered Web Application project stay as
  they are: they are gaps for the project's own team to fill (#614 discussion).
- No migration, no domain change.

## 1. Scroll to the annotations

`project-workspace.ts` `scrollToFragment()` runs in a `setTimeout(0)` after the load, before the
`@if (project())` branch has rendered `#annotations`.

- Look for the section after render (`afterNextRender`), retrying on later frames for up to
  about 2 s while the section isn't there, then `scrollIntoView({ block: 'start' })` within
  `main.main-content`.
- Test: the workspace spec with a fragment, the section rendering after the load; the e2e on
  the Open issues link (`#609` added the link).

## 2. Lookup messages over MCP and the gateway

`InProcessQueryGateway.entityId()` sends a value that isn't an id to the by-key lookup, whose
404 says "No entity … has the key 'Check out'. A key looks like GO-7Q2K9M.". A C4 view of an
unknown system answers a bare 404.

- `entityId()` takes the argument's name and key prefix, and turns the by-key 404 into
  "No use case \"Check out\" in project \"P\": useCase takes the id or key (UC-...) of one of its
  use cases." (`goal` / GO-, and the same shape).
- `getC4View` answers an unknown system with a message: "No system \"X\" in project \"P\":
  system takes the id or key (SE-...) of one of its systems."; an element that isn't a system
  says so.
- Test: `UmlDiagramIT` (and `C4ViewsIT`) over the gateway: an unknown name or key for each of
  `useCase`, `goal` and `system` gets a message naming that argument and its prefix.

## 3. Unchanged candidates on the overview

`ImportSessionDto.pending` counts unchanged candidates, so an import that would change nothing
still shows "ready to review: 5 candidates".

- `ImportSessionDto` gets `unchanged`: undecided or accepted candidates that would change
  nothing (the #609 `sameAsBefore` rule), computed for the list as well as the detail. A
  compatibility constructor keeps the existing callers.
- `importBannerText` / `importBanners` count `pending - unchanged` (and accepted not
  unchanged); no banner when that is 0.
- Test: `DocumentImportIT` (the re-import case asserts `unchanged` on the summary);
  `project-workspace.spec.ts` (an all-unchanged import shows no banner; a mixed one counts only
  the changes).

## Test plan

`tmp/614-verify.sh`: `mvn clean verify`, `CI=1 npm test -- --watch=false`, both `tsc` checks,
`ng build --configuration development`. e2e in CI.

## Out of scope

- Domain goals left unrealized (see Locked decisions).
- #613 (Merge all), #610, #611 on v2.3.

## Risks

- The summary's `unchanged` count runs the provenance lookup for each session in the list:
  a project has few import sessions, and the lookup is one query per matched candidate.

## AC mapping

| AC | Where |
|---|---|
| Project issue opens the overview at Annotations | 1; workspace spec, e2e |
| Each lookup argument's not-found message names it and its prefix | 2; `UmlDiagramIT`, `C4ViewsIT` |
| All-unchanged import shows no banner; mixed counts only changes | 3; `DocumentImportIT`, workspace spec |
