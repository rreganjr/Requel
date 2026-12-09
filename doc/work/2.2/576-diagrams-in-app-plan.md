# #576 Modeling: show UML diagrams in the app with Mermaid — plan

https://github.com/rreganjr/Requel/issues/576

## Summary

Render the #575 diagrams in the browser with Mermaid. A shared `app-diagram` component loads
Mermaid on first use (its own lazy chunk), renders the text to SVG, and shows the source or the
error. The use case editor gets a collapsible Diagrams section (Activity and Sequence tabs); the Use
Cases list gets a Table / Diagram toggle for the project's use case diagram. Each diagram has a
Download PlantUML button. Frontend only; the REST endpoints are already in place from #575.

## Locked decisions

- **List view:** a Table / Diagram toggle in the list toolbar. Diagram replaces the table in the
  same space and is kept in the URL as `?view=diagram`, so it can be linked and survives a reload.
- **Lazy Mermaid:** loaded with `import('mermaid')` behind one shared promise, never imported
  statically. The main bundle must not grow by Mermaid (checked in the verify script).
- **Theme follows the app:** Mermaid's `dark` theme when `ThemeService.isDark()` is true,
  `default` otherwise. A theme switch re-renders what's showing.
- **`securityLevel: 'strict'`:** diagram text holds user-entered names. Strict mode sanitizes the
  SVG and turns off click handlers.
- **Scenario picker:** when the use case has additional scenarios, a select above the tabs
  (primary first, labelled "Primary: <name>"), passed as `scenarioId`. Hidden when there's only
  the primary.
- **PlantUML download:** a client-side blob from `format=plantuml`, saved as
  `<entity key or name>-<type>.puml` (`<project>-usecases.puml` on the list).
- **Load on open:** the Diagrams section starts collapsed and fetches nothing until opened. It
  reloads after a save, an external-change reload, or a scenario change while open.

## Contracts

`core/diagram.service.ts`:

```ts
interface DiagramDto { type: string; format: 'mermaid' | 'plantuml'; title: string; text: string; }
useCaseDiagram(project: string, format?: string): Promise<DiagramDto>
scenarioDiagram(project: string, useCaseId: number, type: 'activity' | 'sequence',
                format?: string, scenarioId?: number): Promise<DiagramDto>
downloadPlantUml(dto: DiagramDto, fileName: string): void
```

`shared/app-diagram.ts`:

- `<app-diagram [text] [title] [loading] [error] [testid]>`.
- Renders the SVG into a host div; a "Show source" toggle shows the text in a `<pre>`.
- On a render error, shows the message and the source.
- Mermaid comes through a `MERMAID_LOADER` injection token, so unit tests can supply a fake;
  jsdom can't lay out SVG.

Test ids:

| Element | Test id |
|---|---|
| Section | `use-case-diagrams` |
| Tabs | `use-case-diagram-tab-activity`, `use-case-diagram-tab-sequence` |
| Rendered SVG host | `diagram-svg` |
| Source | `diagram-source` |
| Error | `diagram-error` |
| Download | `diagram-download-plantuml` |
| List toggle | `use-case-list-view` |
| List diagram | `use-case-list-diagram` |

## Steps

1. `DiagramService` and spec (URLs, query params, the 400 `{error}` message surfaced).
2. `mermaid-loader.ts`: the token plus a default that caches `import('mermaid')` and calls
   `initialize`. Rendering goes through `render(id, text)` with a unique id per call.
3. `app-diagram` component and spec:
   - renders through a fake loader;
   - shows the error and source on a rejected render;
   - toggles the source;
   - re-renders when the text or theme changes;
   - a11y spec (the SVG host gets `role="img"` and `aria-label` = title).
4. Use case editor: the Diagrams section after Additional Scenarios.
   - Not shown in the create wizard.
   - When the use case has no primary scenario, a hint instead of tabs.
   - Includes the tabs, the scenario select, and the download button.
   - Spec covers: lazy fetch on open, tab switch, scenario change, reload after save.
5. Use Cases list:
   - the toggle and `?view=diagram`;
   - the diagram replaces the table;
   - the download button.
   - Spec covers the toggle, the query param and the fetch.
6. e2e `diagrams-576.e2e.ts`:
   - Create a use case with an actor and a primary scenario with steps (one step with a role).
   - Open Diagrams and expect an `svg` under `diagram-svg` for Activity and Sequence.
   - Open the list Diagram view and expect an `svg`.
   - Check that Download PlantUML saves a file beginning `@startuml`.
7. Docs: a short "Diagrams" paragraph in `website/guide` (use cases page) and the user guide if it
   covers the use case editor.

## Test plan

- Unit: the specs above (`--watch=false`). The golden spec from #575 still passes.
- Typecheck, then a production build with `--stats-json`. The verify script fails if any initial
  chunk's inputs include `node_modules/mermaid`, and prints the initial total against
  `release/2.2`.
- e2e locally against a fresh MySQL (the #516 setup), then in CI.

## Out of scope

- Server-side PlantUML rendering, and SVG or PNG export.
- Goal graph (#577) and C4 views. The component is generic, so they can reuse it.
- Pan and zoom. Large diagrams scroll horizontally in their box.

## Risks

- **Mermaid chunk size** (~1MB+ with its own lazy subchunks). It is only fetched when a diagram is
  opened. The `initial` budget is unaffected by lazy chunks.
- **Dark theme contrast:** check both themes by eye during e2e (screenshots).
- **Render ids:** Mermaid leaves a temporary element when a render fails. Clean up by id.

## AC mapping

| AC | Covered by |
|---|---|
| Renders with and without roles | e2e (step with and without role) plus golden files from #575 |
| Main bundle doesn't grow | verify script stats check |
| Unit tests for the component | `app-diagram.spec.ts` |
| e2e opens Diagrams and sees an SVG | `diagrams-576.e2e.ts` |
