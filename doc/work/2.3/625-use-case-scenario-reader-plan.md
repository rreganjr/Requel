# #625 Scenario-first Use Case implementation plan

https://github.com/rreganjr/Requel/issues/625

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are in `tmp/use-case-ux/`.

## Summary

The current Use Case editor puts the primary scenario, diagrams, related requirements, and actors in one long page. Users can preview the primary steps, then have to find the matching step in the scenario editor. Make the scenario reader the landing view and give the editor an explicit return path to the same scenario and step.

| View | Mockup |
| --- | --- |
| Scenario reader and primary steps, for a user who can edit | `01-use-case-scenario-reader.png` |
| The same reader for a user who cannot edit | `09-use-case-read-only.png` |
| Activity diagram for the selected scenario | `06-use-case-reader-diagram.png` |
| Goals, stories, and model relationships | `07-use-case-traceability.png` |
| Primary and additional actors | `08-use-case-actors.png` |
| Scenario editor opened at a step | `04-scenario-editor-from-use-case.png` |
| Return to the reader after saving | `05-use-case-return-after-save.png` |
| Consistency review launched from the Use Case | `tmp/corpus-analysis-ux/07-use-case-consistency-review.png` |

## 1. Use Case reader

- Keep direct use case URLs and use the saved use case's **Scenarios** view as the landing. Show the name, description, primary actor, and review status in the header. **Edit use case** opens the existing details form, where the available actions and saves follow existing permissions and validation. Land by permission. A user who can edit the use case sees the reader with **Edit use case**, **Add scenario**, **Edit scenario**, and **Edit step**. A user who cannot sees the same reader as a static page with none of those actions. Scenario selection, Steps and Diagram, the PlantUML download, the tabs, and links work for both. Keep the existing creation wizard and its association steps.
- Provide **Scenarios**, **Traceability**, **Actors**, and **Notes & issues** as views of the same use case. Keep the active view and scenario in validated route state so links and browser Back are predictable. Preserve the selected scenario and its Steps or Diagram mode when switching views.
- List the primary scenario first and label additional scenarios with their stored type, such as **Alternative** or **Exception**. On desktop use a left rail and selected scenario panel. At narrow widths put the selector above the panel with the same available scenarios and actions. If the use case has only additional scenarios, select the first available one. If it has no scenarios, show the existing create and select paths where permitted.
- Render ordered steps with the actor names resolved for this use case, retaining linked sub-scenarios and step issue indicators where available. Use the existing scenario summary and detail reads via `ScenarioService`. Fetch details for the selected scenario as needed, ignore late results from a previous selection, and provide local loading, no-steps, and retry states. Keep **Add scenario**, including primary create/select and existing additional association management, available to editors. Distinguish an empty scenario from a failed load.

## 2. Diagrams, traceability, and actors

- Put **Steps** and **Diagram** on the selected scenario panel. Give the diagram the same scenario selection as Steps. Adapt `UseCaseDiagramsComponent` and reuse `DiagramService` for Activity, Sequence, and PlantUML download. Request the selected view when visible, refresh after saves and association changes, and keep errors local. Honor the current diagram service's eligibility rules and explain an unavailable diagram while leaving Steps usable.
- Use the **Traceability** tab for linked goals, stories, and model relationships under **Realized by**. Give each item its existing destination and retain goal and story association changes where permitted. Keep model relationship editing in the Model workspace. The compact link summary on the reader opens this tab. Use saved use case associations for the counts and keep this view independent of the selected scenario.
- Show the primary actor in the header and on **Actors**, with additional actors in their own section. Link actors to their existing pages. **Change primary actor** can focus the primary actor field in the use case form. Reuse the additional actor selector and removal flow. Verify changing the primary actor updates how role-based steps read in this use case.
- Place existing use case annotations under **Notes & issues**. Keep current annotation interactions, permissions, and direct links to the applicable annotation section.

## 3. Edit a scenario and return

- **Edit scenario** opens the existing scenario editor with use case context. **Edit step** opens that same editor and focuses the selected editable step. Carry the use case, scenario, chosen view, and optional step reference in query parameters on the scenario editor URL, so the context survives a reload and a copied link. This settles the release plan's open decision. Put the parsing and the return navigation in one small helper that #628 reuses when it rebuilds the editor. Validate that the scenario belongs to the indicated use case and the step is still present. Identify the use case, scenario, and step by key (#648). There is no occurrence index: the step selector excludes steps already in the scenario, and where older data has the same step twice, focus its first occurrence. Fall back to the scenario heading when the step can no longer be located.
- Show **Back to [use case]** and **Save & return** when entered with valid use case context. Use the existing save path for both **Save** and **Save & return**. Stay in the editor on failure or conflict and retain the entered changes. Preserve the unsaved-change guard on Back. Direct access from the Scenarios list keeps its existing destination and save behavior. A shared scenario remains shared.
- After a successful **Save & return**, reload the saved scenario and restore the selected scenario, view, and edited step. Restore focus to the corresponding control where visible, and highlight the updated row in Steps. Refresh the Activity or Sequence diagram when opened, or immediately if Diagram was the return view. If the scenario was removed, fall back to the primary scenario or the current empty state.

## 4. Consistency review entry point

- The **Review consistency** action ships with #639, which lands after this ticket and owns the shared review. This ticket leaves room for it beside the other item actions and makes the reader's scenario and view restorable from the URL, which is what #639 needs to return here. When #639 adds the action, it opens the shared review with this use case selected, including its primary actor, primary and additional scenarios, nested scenarios, and their steps, using the saved use case rather than the currently selected scenario.
- The Consistency review follow-up owns the scope preview, run controls, and shared results. Keep use-case and project access and run authorization aligned with that flow. The corresponding Goal entry point is in [#627](https://github.com/rreganjr/Requel/issues/627). Follow-up ticket: [#639](https://github.com/rreganjr/Requel/issues/639).

## Verification

- Cover primary, alternative, exception, no primary, and no scenario use cases. Verify selection after reload and browser Back, including stale scenario IDs and responses that arrive out of order. Check how shared scenarios read under use cases with different primary actors.
- Open an exception step, edit it, and use **Save & return**. Confirm the same scenario and updated step appear in the reader, then open Diagram and verify it reflects the saved edit. Repeat from Diagram, with a failed save, with unsaved changes on Back, and from a direct scenario editor link.
- Exercise Activity and Sequence with more than one scenario and download PlantUML for each. Verify existing goal, story, actor, model relationship, and annotation links. Test adding or removing associations with an editor, read-only access, keyboard focus, both themes, and a narrow layout.
- Reload, and follow a copied link, with an alternative scenario and the Diagram view selected. Verify both are restored. #639 verifies the **Review consistency** scope and the return to this state.

## Locked decisions

### At review (Ron), December 21, 2026

1. **Four tabs chosen by `tab=`:** Scenarios (the default), Traceability, Actors, and Notes & issues. The selected scenario is `scenario=<key>` and its Steps or Diagram mode is `view=`.
2. **Landing by permission.** A user who can edit sees the reader with **Edit use case**, **Add scenario**, **Edit scenario**, and **Edit step**. A user who cannot sees the same reader as a static page.
3. **This ticket adds tab support to the shared editor shell.** #626, #627, #630, #631, and #633 reuse it.
4. **The return context travels in query parameters on the scenario editor URL:** the use case, scenario, view, and step. One helper parses it and navigates back, and #628 reuses that helper.
5. **A step is identified by its key, with no occurrence index.** If older data has the same step twice in a scenario, the first occurrence is focused.
6. **The Review consistency action ships with #639.** This ticket leaves room for it.
7. **Edit use case opens the existing details form.** The primary actor is changed there.
8. **Frontend only.**

## Out of scope

- The scenario editor's own redesign and step reuse (#628).
- Editing model relationships, which stays in the Model workspace.
- The Review consistency flow (#639).

## Risks

- **The scenario editor is changed here and rebuilt in #628.** Keep this ticket's changes to the editor small: the return helper, the two return actions, and step focus.
- **Tab support in the shared shell** is used by five later tickets. Get its URL handling and dirty-form behavior right here, with specs in the shell, not in the Use Case page.
- **Shared scenarios** read differently under use cases with different primary actors. The reader resolves actor names for this use case; the spec covers one scenario under two use cases.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| Scenarios opens first with the primary selected; alternative and exception scenarios selectable; steps show who acts; create, link, and manage under existing permissions | Reader specs for primary, alternative, exception, no primary, and no scenario |
| Steps and Diagram show the same scenario; Activity, Sequence, and PlantUML download; failures leave Steps available | Diagram specs with more than one scenario and a failed diagram |
| Traceability shows goals, stories, and realizing relationships; Actors lists primary and additional; the header shows the primary actor; Notes & issues opens annotations | Tab specs and link checks |
| Edit scenario and Edit step open the editor; Back and Save & return come back to the same scenario, view, and step | The edit-and-return walk, from Steps and from Diagram, with a failed save and with unsaved changes |
| Lands by permission; keyboard and narrow widths work; existing creation, direct scenario links, and read-only access remain | Role specs against `09-use-case-read-only.png`; keyboard and narrow checks |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #643 and #648 (item links by key).
- **Hands off to:** #628 reuses the return helper. #639 adds the **Review consistency** action. #626, #627, #630, #631, and #633 reuse the tab support this ticket adds to the shared editor shell (`tab` query parameter).
- **Touches:** Frontend only.
- **Existing Playwright coverage to update in the same PR:** `use-cases`, `scenarios`, `diagrams-576`; page objects `UseCaseEditorPage`, `ScenarioEditorPage`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
