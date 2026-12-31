# #628 Scenarios and Steps redesign implementation plan

https://github.com/rreganjr/Requel/issues/628

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are in `tmp/scenario-steps-ux/`.

## Summary

A scenario owns an ordered sequence. A project step has its own identity and can appear in multiple sequences. Make the scenario editor the place to arrange steps, and keep the top-level **Steps** page as the place to find and inspect project-wide steps. When users change shared wording, show the affected scenarios before they choose to edit the shared record or create a copy for the current scenario.

| View | Mockup |
| --- | --- |
| Scenario sequence with a shared step expanded | `01-scenario-step-sequence.png` |
| Add a new step or reuse an existing project step | `02-scenario-reuse-step.png` |
| Project-wide Steps list | `03-project-steps-list.png` |
| Shared step detail with scenario usage | `04-shared-step-details.png` |
| Use a copy in the current scenario | `05-scenario-copy-shared-step.png` |

## 1. Edit the scenario sequence

- Keep the existing Scenarios list, saved scenario routes, and creation wizard. Open saved scenarios on **Steps**, with **Details**, **Used in**, and **Notes & issues** next to it. Reuse the current scenario fields, review controls, scenario references, and annotations.
- Show ordered rows with the action, contextual actor, and available issue indicator. Keep drag reorder and offer keyboard-operable move actions. Keep sub-scenarios as linked scenario rows. Insert, reorder, and remove rows in the scenario draft and apply the sequence in **Save scenario**.
- Coordinate with #625, which lands first and adds the return context to the current editor. Reuse its query parameters and return helper rather than adding a second mechanism. **Edit step** from a Use Case focuses the corresponding row. A shared row exposes its usage and explicit edit choices. Keep **Back to [use case]** and **Save & return** when a valid source use case is present. After saving a replacement, resolve the new row identity before returning focus to it. Retain existing draft protection when leaving a scenario.
- **Add step** offers **Reuse existing** and **Write new**, with the intended insertion point visible. Reuse the project's searchable plain-step list and keep the current exclusion for steps already in the scenario. Show the action, actor role, and available usage. Selecting an existing step adds its stable ID to the sequence draft. Keep **Add sub-scenario** as a distinct action using the existing selector and validation.

## 2. Project Steps and shared edits

- Keep **Steps** in the project navigation. List each plain step once by ID. Show its actor role, type, distinct scenario count, and open issues. Preserve the search, type, shared, and issue filters and their URL state. **Open step** opens the step detail. A usage count can link to **Used in** on that detail. Return to the filtered list when it was the entry point.
- Use the current project step summary for saved usage counts, including the scenario row's **Shared** indicator. Load the selected step's detail for the affected scenario names and links. Use the step ID for matching and reuse project-scoped reads to avoid a request per row. Refresh usage after a sequence change and give failed usage reads a retry state.
- **Edit shared step** opens the existing step detail with the latest usage visible before save. Keep the actor role, action, type, notes, per-use-case **Reads as** previews, and existing annotation access. Use the versioned `EditScenarioStep` command for **Save shared step**. Update the same record in every scenario that references it. From a scenario, return to the originating row after editing. Protect any pending sequence draft before leaving for a separately saved step edit.
- Represent reused and retained rows as references when saving structural sequence changes. The existing `EditScenario` path can write step fields for every existing row it receives. Review that contract and provide reference-only semantics for the new editor where needed, with compatibility for existing callers. Test that reordering or reusing a step cannot overwrite an independent edit with stale step fields.

## 3. Use a copy here

- Open **Use a copy here** from the shared row. Name the current scenario, the affected position, and the other scenarios that use the original. Prefill the copy with the source action, notes field, type, and actor role. Request a distinct action name and apply the existing project-wide name validation. Give the new step its own identity and annotations. Existing discussion and issue history belongs to the original step.
- Stage the new step in place of the selected occurrence. Save the new step and the sequence replacement together through the scenario save transaction so a failed save leaves the original sequence and shared step intact. Keep the original in the other scenarios. The existing generic copy command links the source annotations to its copy, so use the scenario's new-step path or another transactional path that creates the proposed independent record.
- Recheck the version of the scenario, the selected occurrence, and the source's other uses at save. If another edit removed the row or left this scenario as the last user of the step, explain the change and allow the user to refresh or cancel the copy. This matters because the current sequence save deletes a removed plain step after its final scenario drops it.
- Keep add, reorder, link, copy, and content edits behind the existing scenario edit permissions and command authorization. For an explicit remove action, show when it only unlinks this sequence and when it removes the last use of the step.

## Verification

- Reuse one step in two scenarios and confirm that both rows point to the same ID. Verify scenario counts, shared filters, open issue indicators, actor-role readings, and navigation back to the originating scenario row or filtered Steps list.
- Save a shared wording change and see it in both scenarios. Reorder or link from a stale scenario view after a step edit and confirm the newer step fields survive. Verify read-only access, keyboard reordering, a nested scenario, and duplicate-link validation.
- Copy a shared row and verify that the saved sequence contains the new ID at the same position. Confirm that the other scenario keeps the original ID and wording, and that the new ID has its own notes and discussion. Exercise cancel, duplicate name, stale scenario version, final-use change, and a forced save failure. Check that the failure leaves the draft retryable and creates no orphan.
- Exercise #625's **Save & return** for a normal sequence edit and a copied step. Verify that the use case reader restores the scenario and the intended step, and that its diagram refreshes when opened.

## Locked decisions

### At review (Ron), December 21, 2026

1. **A reused or unchanged row is saved as a reference, on the existing `EditScenario` command.** A row in `steps` that has a `stepId` and no content fields links that step and writes nothing to it. A row with a `stepId` and content edits the step, as today. A row with no `stepId` creates a step. There is no new command, and callers that send content keep today's behavior.
2. **The new editor sends content only for a row the user edited in this session.** Reordering, linking, and removing rows send references, so a stale scenario view cannot overwrite a newer edit to a shared step.
3. **Use a copy here is a new step in the scenario save.** The copy is a row with no `stepId`, prefilled from the source and given a distinct action, placed where the shared row was. It is created in the same transaction as the sequence change. The generic copy command is not used, because it links the source's annotations to the copy.
4. **Edit shared step is a separate save** through `EditScenarioStep`, with the affected scenarios shown first. It changes the step in every scenario that uses it.
5. **Removing the last use of a plain step still deletes the step,** as the sequence save does today. The remove action says when that will happen.
6. **Tabs chosen by `tab=`:** Steps (the default), Details, Used in, and Notes & issues. The return context from a Use Case reuses #625's query parameters and helper.
7. **13 points.** Server and frontend; no migration.

## Out of scope

- Changing how a step's actor role reads in a use case.
- Merging steps (#613) or converting a step to a scenario.
- Keeping an orphaned step when its last scenario drops it.

## Risks

- **Decision 1 changes what a request means.** A row with a `stepId` and null content was never sent by the current editor, but another caller might send it and expect an error or a no-op. Check the gateway, the MCP tools, and the importers before relying on it, and say so in the API description.
- **Stale overwrites are the bug this ticket prevents.** The test edits a shared step from one scenario, then reorders from a stale view of another, and asserts the edit survives.
- **The copy and the last-use delete meet.** If another edit leaves this scenario as the step's only user while the copy dialog is open, replacing the row deletes the original. Section 3's recheck at save covers it; the test forces it.
- **The scenario editor was changed by #625.** Keep its return helper and both return actions working; the last verification bullet walks them.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| The editor opens on Steps; insert, reorder, open sub-scenarios; Add step offers Reuse existing and Write new; reuse links the saved record | Reuse one step in two scenarios and compare ids; keyboard reorder; nested scenario |
| A shared row shows its count and where it is used; the Steps page lists each step once with type, usage, and issues; search and filters survive a round trip | Count and filter specs; return to the filtered Steps list |
| Edit shared step shows affected scenarios and updates every use; structural changes leave step content alone | Shared wording change seen in both scenarios; the stale reorder test |
| Use a copy here places a new step and leaves the original elsewhere; a rejected or cancelled change leaves the saved sequence intact | Copy tests: new id in place, original kept, own notes; cancel, duplicate name, stale version, final-use change, forced failure with no orphan |
| Permissions, keyboard, issue indicators, sub-scenario navigation; Save & return restores the use case scenario and step | Read-only spec; the #625 Save & return walk for a normal edit and a copied step |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #625 (return context) and #643. The Steps list takes the shared list layout from #632.
- **Hands off to:** None.
- **Touches:** Backend and frontend. Reference-only sequence saves and the transactional copy change `modules/**`, so the gate includes `mvn clean verify`. No migration expected.
- **Existing Playwright coverage to update in the same PR:** `scenarios`, `scenario-steps-143`, `step-list-505`, `step-page-476`, `step-reuse-483`, `step-actor-role-468`; page object `ScenarioEditorPage`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
