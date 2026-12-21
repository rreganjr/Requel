# #625 Scenario-first Use Case implementation plan

https://github.com/rreganjr/Requel/issues/625

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are in `tmp/use-case-ux/`.

## Summary

The current Use Case editor puts the primary scenario, diagrams, related requirements, and actors in one long page. Users can preview the primary steps, then have to find the matching step in the scenario editor. Make the scenario reader the landing view and give the editor an explicit return path to the same scenario and step.

| View | Mockup |
| --- | --- |
| Scenario reader and primary steps | `01-use-case-scenario-reader.png` |
| Activity diagram for the selected scenario | `06-use-case-reader-diagram.png` |
| Goals, stories, and model relationships | `07-use-case-traceability.png` |
| Primary and additional actors | `08-use-case-actors.png` |
| Scenario editor opened at a step | `04-scenario-editor-from-use-case.png` |
| Return to the reader after saving | `05-use-case-return-after-save.png` |
| Consistency review launched from the Use Case | `tmp/corpus-analysis-ux/07-use-case-consistency-review.png` |

## 1. Use Case reader

- Keep direct use case URLs and use the saved use case's **Scenarios** view as the landing. Show the name, description, primary actor, and review status in the header. **Edit use case** opens the existing details form, where the available actions and saves follow existing permissions and validation. Keep the existing creation wizard and its association steps.
- Provide **Scenarios**, **Traceability**, **Actors**, and **Notes & issues** as views of the same use case. Keep the active view and scenario in validated route state so links and browser Back are predictable. Preserve the selected scenario and its Steps or Diagram mode when switching views.
- List the primary scenario first and label additional scenarios with their stored type, such as **Alternative** or **Exception**. On desktop use a left rail and selected scenario panel. At narrow widths put the selector above the panel with the same available scenarios and actions. If the use case has only additional scenarios, select the first available one. If it has no scenarios, show the existing create and select paths where permitted.
- Render ordered steps with the actor names resolved for this use case, retaining linked sub-scenarios and step issue indicators where available. Use the existing scenario summary and detail reads via `ScenarioService`. Fetch details for the selected scenario as needed, ignore late results from a previous selection, and provide local loading, no-steps, and retry states. Keep **Add scenario**, including primary create/select and existing additional association management, available to editors. Distinguish an empty scenario from a failed load.

## 2. Diagrams, traceability, and actors

- Put **Steps** and **Diagram** on the selected scenario panel. Give the diagram the same scenario selection as Steps. Adapt `UseCaseDiagramsComponent` and reuse `DiagramService` for Activity, Sequence, and PlantUML download. Request the selected view when visible, refresh after saves and association changes, and keep errors local. Honor the current diagram service's eligibility rules and explain an unavailable diagram while leaving Steps usable.
- Use the **Traceability** tab for linked goals, stories, and model relationships under **Realized by**. Give each item its existing destination and retain goal and story association changes where permitted. Keep model relationship editing in the Model workspace. The compact link summary on the reader opens this tab. Use saved use case associations for the counts and keep this view independent of the selected scenario.
- Show the primary actor in the header and on **Actors**, with additional actors in their own section. Link actors to their existing pages. **Change primary actor** can focus the primary actor field in the use case form. Reuse the additional actor selector and removal flow. Verify changing the primary actor updates how role-based steps read in this use case.
- Place existing use case annotations under **Notes & issues**. Keep current annotation interactions, permissions, and direct links to the applicable annotation section.

## 3. Edit a scenario and return

- **Edit scenario** opens the existing scenario editor with use case context. **Edit step** opens that same editor and focuses the selected editable step. Carry the use case, scenario, chosen view, and optional step reference in navigation state supported by a direct URL or reload. Validate that the scenario belongs to the indicated use case and the step is still present. Use stable identifiers for each item, with an occurrence when a step is reused in the same scenario. Fall back to the scenario heading when the step can no longer be located.
- Show **Back to [use case]** and **Save & return** when entered with valid use case context. Use the existing save path for both **Save** and **Save & return**. Stay in the editor on failure or conflict and retain the entered changes. Preserve the unsaved-change guard on Back. Direct access from the Scenarios list keeps its existing destination and save behavior. A shared scenario remains shared.
- After a successful **Save & return**, reload the saved scenario and restore the selected scenario, view, and edited step. Restore focus to the corresponding control where visible, and highlight the updated row in Steps. Refresh the Activity or Sequence diagram when opened, or immediately if Diagram was the return view. If the scenario was removed, fall back to the primary scenario or the current empty state.

## 4. Consistency review entry point

- Provide **Review consistency** on the saved Use Case reader. It opens the shared review with this use case selected, including its primary actor, primary and additional scenarios, nested scenarios, and their steps. It uses the saved use case rather than the currently selected scenario. On close or return, restore the reader view and focus to the entry point.
- The Consistency review follow-up owns the scope preview, run controls, and shared results. Keep use-case and project access and run authorization aligned with that flow. The corresponding Goal entry point is in [#627](https://github.com/rreganjr/Requel/issues/627). Follow-up ticket: [#639](https://github.com/rreganjr/Requel/issues/639).

## Verification

- Cover primary, alternative, exception, no primary, and no scenario use cases. Verify selection after reload and browser Back, including stale scenario IDs and responses that arrive out of order. Check how shared scenarios read under use cases with different primary actors.
- Open an exception step, edit it, and use **Save & return**. Confirm the same scenario and updated step appear in the reader, then open Diagram and verify it reflects the saved edit. Repeat from Diagram, with a failed save, with unsaved changes on Back, and from a direct scenario editor link.
- Exercise Activity and Sequence with more than one scenario and download PlantUML for each. Verify existing goal, story, actor, model relationship, and annotation links. Test adding or removing associations with an editor, read-only access, keyboard focus, both themes, and a narrow layout.
- Open **Review consistency** with an alternative scenario selected. Verify the scope includes the saved use case and all eligible scenarios and steps, and closing the review restores the previously selected scenario and view.
