# #638 Assistants and AI definitions redesign implementation plan

https://github.com/rreganjr/Requel/issues/638

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are attached to the issue and available locally in `tmp/assistants-ux/`.

## Summary

Give project checks, AI definitions, and AI data handling a shared destination under Project tools. Make the scope of a re-run visible and let a user choose individual checks for that run. Show which definition is in effect and what will take over if a project override is reverted.

| View | Mockup |
| --- | --- |
| Project checks with automatic checks and on-demand groups | `01-project-checks.png` |
| One-time checkbox selection for re-running checks | `02-re-run-project-checks.png` |
| AI definitions with source, effective coverage, and status | `03-ai-definitions.png` |
| Project override compared with the definition it would revert to | `04-compare-ai-definition.png` |
| Project data handling with external provider permission and masking | `05-ai-data-handling.png` |

## 1. Project checks and the re-run dialog

- Open **Assistants** from Project tools in the Project brief (#615), with **Project checks**, **AI definitions**, and **Data handling** reachable directly. Give it its own route under the project, `/projects/:name/assistants`, with `tab=checks`, `tab=definitions`, and `tab=data-handling`, in place of the panel on the overview. #639 links to the Data handling tab, and #641 reuses the definitions list and editor for organizations. Keep the current definitions and editor URLs working. Use the existing catalog and project setting commands for check toggles. Describe what each automatic check does and group on-demand AI review, policies, and corpus analysis by where they run. Link to Open Issues for findings.
- **Re-run checks** opens a modal showing eligible automatic checks. Preselect checks that are on in the project and show each stored setting in a separate **Project default** column. Let the user select any available check for this run, including a check whose project default is off. **Reset to defaults** reselects from the loaded project defaults. Keep the run action available when all defaults are off if at least one check is available to select. Disable submission when the selection is empty, and reflect the selected count in the button label.
- Submit the explicit check IDs with the existing project analysis command. Keep inputs available while a request is rejected or retried, and prevent a second submission while the first is pending. On acceptance, tell users that findings appear in Open Issues as processing completes. Keep project edits under `Project[Edit]`, re-runs under `Annotation[Edit]`, and definition management under `AssistantDefinition[Edit]`.

## 2. Server changes for per-run selection

| Layer | Change |
| --- | --- |
| Command input and validation | Add optional `assistantIds` to `AnalyzeProjectInput`, pass it through `ProjectCommandRegistrar`, and hold the validated selection on `AnalyzeProjectCommandImpl`. An omitted value preserves the current behavior for API, CLI, and gateway callers. Reject an explicitly empty selection, blank or unknown IDs, and checks outside the server's run-on-demand catalog for an ordinary item analysis. Normalize duplicate IDs. |
| Eligibility | Derive the selectable IDs from registered automatic project checks using the same server-side rule for the read and the command. The existing project assistant read can expose eligibility additively if the group alone is insufficient. Keep admin- or server-unavailable checks out of the eligible list. A project switch controls the default value for an eligible check. |
| Dispatch | Add an optional selection to `ProjectAnalysisRequestSource` with a default for other implementers. Carry it through `AnalysisInvokingCommandHandler` and `AnalysisRequestDispatcher` into each queued `AnalysisRequest`. Use a named internal request attribute with an immutable list of IDs. The run store already persists request attributes, so this can round-trip with the queued job. |
| Registry and worker | For an explicit selection, dispatch only the selected eligible check IDs that handle the ordinary task and match the current target type. Override project-disabled status for those IDs in that request only. Keep all stored switches and checks triggered by edits or imports on their existing paths. Treat targets with no applicable selected check as skipped. |
| Findings | Keep existing permission checks, batching, and per-assistant cleanup and reconciliation. Only assistants that ran may reconcile their findings. Previously raised findings from an unselected check stay in scope for that check's next run. |

- Apply the override in the server's assistant selection, before filtering out project-disabled checks, with normal target and task eligibility still enforced. Earlier API clients, project imports, on-demand AI reviews and policies, and corpus requests carry no selection attribute and keep their current routing.
- Protect the stored settings from concurrent edits and runs by treating the selected list as immutable request data. A concurrent edit still uses its own normal settings. A worker that reloads a queued request must have the submitted list. Verify that a spelling-only run cannot clear or resolve a finding produced by vague-word checks.

## 3. AI definitions and comparison

- Use the shared search and list patterns from #632. Show effective definitions with their name, kind, source, version, coverage, and status. Use server-provided `inEffectFor` and the existing definition layer rules to show the effective scope. A switched-off definition has no active coverage. Keep bundled, organization, and project sources distinguishable, including the newer-version indication for overrides.
- Keep existing routes, authoring fields, and customize, save, revert, and delete commands. Keep the organization's versions of these views working with their current authority. Use the existing project copy and inherited instructions for the side-by-side comparison. Clearly label which definition is active now and which would become active on revert.
- Check the inherited comparison against actual resolution order. The current detail API's baseline can follow the source a copy was forked from, which can differ from the layer that would now win on revert. If they differ, expose the actual revert target as an additive detail field using the same resolver used for effective definitions. Preserve the existing baseline field for current clients. Confirm the target shown on revert and handle stale definition or inheritance state with the current version checks and refreshed comparison.

## 4. AI data handling

- Keep the existing read and change commands and place **Allow external AI providers** apart from the five independent masking switches. Show the actual project setting and explain that local AI can run when configured. Explain that masking applies to text sent to either locality. Keep a definition's local-only setting visible in its editor.
- Preserve the server-side provider and redaction guards. Give each switch pending, saved, and failed feedback. Revert an optimistic value if the server rejects the write. Provide an unavailable state and retry for missing settings, and keep display and editing permissions consistent with the current project controls.

## Verification

- Update the Assistants and AI definitions UI coverage. Verify seeded defaults, reset, spelling-only and spelling-plus-vague-words selections, including a normally off check, all defaults off, and the empty selection. Check read-only project users, the re-run permission, keyboard focus, narrow layouts, and direct definition links.
- Extend dispatcher and project analysis tests to cover rejection of empty, unknown, and non-automatic selections; a selected project-off check; a queued selection rebuilt from storage; and a target outside the selected check's scope. Exercise both subset and normal runs. Verify unrelated findings and stored defaults remain intact. Verify caller omission and import-triggered runs still use existing defaults.
- Check bundled, organization, and project sources and their effective coverage. Compare a project copy with a newer organization definition, including the case in which a formerly bundled copy now sits above an organization definition. Verify revert behavior, stale versions, permission checks, and the organization route.
- Check external provider permission and masking independently. Verify that denied remote requests and definition-level local-only behavior remain enforced, and that a failed settings change leaves the saved project values visible.

## Locked decisions

### At review (Ron), December 21, 2026

1. **Assistants is its own page at `/projects/:name/assistants`,** with three tabs chosen by `tab=`: Project checks (the default), AI definitions, and Data handling. It replaces the panel on the overview. Existing definition and editor URLs keep working.
2. **A re-run takes an explicit list of checks for that run only.** `assistantIds` is optional on the project analysis command. Omitted, the run uses the project's defaults, as today. An empty list, an unknown id, or a check that is not an automatic project check is refused.
3. **A selected check runs even if its project default is off, for that run only.** The stored settings and every automatic run are untouched.
4. **Only checks that ran may update their findings.** A spelling-only run cannot clear or resolve a finding from another check.
5. **The selection travels with the queued request** as an immutable attribute, so a worker that reloads the request sees the list that was submitted. No migration: the run store already persists request attributes.
6. **The definition comparison shows the definition that would actually apply after a revert,** from the same resolver that decides effective definitions. Where that differs from the copy's original baseline, the read gains an additive field for the real revert target.
7. **Data handling keeps the external-provider permission apart from the five masking switches.** The server's provider and redaction guards do not change.
8. **Permissions stay as they are:** project settings under `Project[Edit]`, re-runs under `Annotation[Edit]`, definitions under `AssistantDefinition[Edit]`.
9. **13 points.** Server and frontend.

## Out of scope

- New checks, or changes to what a check finds.
- Scheduling re-runs.
- The Consistency review flow (#639), which only gets a link from here.
- Organization-level definition management beyond keeping its routes working (#641 reuses these views).

## Risks

- **Findings from unselected checks must survive.** This is the bug the per-run selection could introduce. The test runs spelling alone on an item that has a vague-word finding and asserts it is still open.
- **The selection crosses a queue.** If the attribute is lost on the way, the run silently uses defaults. Test a queued selection rebuilt from storage.
- **Revert target and baseline can differ** when a formerly bundled copy now sits above an organization definition. The comparison must show what a revert will really do.
- **Moving the panel to a page** changes links from the overview and from findings. #615 leaves the entry in Project tools for this ticket to retarget.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| Assistants has Project checks, AI definitions, and Data handling; checks show what they do and whether they are on; on-demand groups have their own run context | Page and tab specs; direct links to each tab |
| Re-run starts with enabled checks selected, allows any subset including a default-off check, shows defaults separately, resets to them, and needs at least one | Dialog specs: seeded defaults, reset, subset, a default-off check, all defaults off, empty selection |
| The server validates the ids and applies them to that run only; callers that omit a selection use defaults; unselected checks' findings are preserved; settings and future runs are unchanged | Dispatcher and analysis tests for each rejection, a project-off check, a rebuilt queued selection, and the preserved finding |
| AI definitions shows source, version, status, and coverage, and compares an override with what applies after revert | Bundled, organization, and project sources; the formerly bundled copy case; revert and stale version |
| Data handling shows provider permission and masking separately with feedback; server rules are enforced | Independent switch tests; denied remote request; failed settings change |
| Keyboard and narrow layouts; errors explain and allow retry | Read-only user, re-run permission, keyboard focus, narrow checks |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #615 (Project tools), #632 (list patterns), and #643.
- **Hands off to:** #639 links to Data handling and renames the corpus analysis group. #641 reuses the definitions list and editor.
- **Touches:** Backend and frontend. `assistantIds` on the project analysis command, the eligibility rule, and the revert-target field change `modules/**`, so the gate includes `mvn clean verify`. No migration expected, since the run store already persists request attributes.
- **Existing Playwright coverage to update in the same PR:** `org-definitions-370`. No existing e2e covers the project Assistants panel, so add one for the re-run dialog. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
