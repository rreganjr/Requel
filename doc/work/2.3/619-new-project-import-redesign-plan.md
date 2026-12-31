# #619 New project wizard and import redesign implementation plan

https://github.com/rreganjr/Requel/issues/619

Target release **2.3**. The approved mockups are attached to the issue and also available in `tmp/import-ux/`.

## Summary

The current wizard creates a project when the user leaves Details. Domains and Tags come before the optional idea step, and the final action has to coordinate the idea session after the project already exists. In existing projects, choosing a file starts extraction immediately, while a pasted document or an idea requires an explicit submit. Import review puts the proposed items, their evidence, and the Apply action in a long list. Two QA observations inform the redesign: the document button can look selected while the idea mode is active, and the distinction between accepting a candidate and applying it takes extra explanation.

Keep the wizard. Put the starting choice first, put Tags last, and send idea and document imports from either entry point into the same review screen.

| Part of the flow | Approved mockup in `tmp/import-ux/` |
| --- | --- |
| Starting point and domain choice | `08-new-project-starting-point.png` |
| Source, with idea and upload states | `09-new-project-idea-source.png`, `10-new-project-document-source.png` |
| Editable project details and final tags | `11-new-project-prefilled-details.png`, `12-new-project-tags.png` |
| Existing project tools | `13-project-tools-add-content.png` |
| Existing project import, with document and idea states | `02-import-from-document.png`, `03-import-from-idea.png` |
| Shared review, with idea evidence and a document update | `04-review-idea-draft.png`, `05-review-document-update.png` |

## 1. New project wizard

| Starting point | Steps after Starting point | Final action |
| --- | --- | --- |
| Empty project | Project details → Tags | Create project |
| Domain | Choose one available domain on Starting point → Project details → Tags | Create project with domain |
| Idea or document | Source, with Enter an idea or Upload a document → Project details → Tags | Create project & draft or Create project & extract |

- Keep **Project name** required, with optional organization and description. For an idea, propose the first nonblank line as the name and the remainder as the description. Keep a single-line idea available as description text. For a file, suggest the basename without its extension and leave the description editable. Use the existing name limit and validation for suggestions and manual edits. Prefill in the client without sending the source for AI processing.
- Keep the idea, selected file, chosen domain, and entered details in wizard state while navigating Back. When the source changes, update blank fields or fields still holding the previous suggestion. Preserve fields the user edited. Run dirty checks over the full wizard draft, including optional tags, so leaving before creation behaves consistently.
- At Source, show the file name, supported file types and size limits, and a way to change the selection. Use the existing server-level availability check for the selected mode and check project-level eligibility when the project exists. If a mode is unavailable, show the reason and leave Empty project and any available domain usable. Validate source inputs before the final submission.
- Queue optional tag selections as category and value until creation returns the project ID. Reuse existing tag validation, category handling, and creation/assignment commands. The current tag selector writes immediately and needs an entity ID, so reuse its tag semantics and applicable controls with a local draft state for this step.
- Make the final button the only action that creates the project. Submit details once, capture the returned project ID and saved name, then apply the selected domain and tags as applicable. Start extraction or drafting in the created project and open the exact returned session. The session's own progress state covers processing that continues after it starts. Open the project Overview for a successful Empty or Domain path.
- Track project creation, domain/tag setup, and import start as separate outcomes. If a follow-up fails, state that the project was created and identify the step that failed. Offer retry of that step and a link to the project. Keep the entered idea or selected file available while recovery is open. A reload may require reselecting a file. Handle repeated clicks and ambiguous responses without creating a second project or blindly starting another import. Reuse the existing command and error handling with a stable request identity where the command stack supports it. Correlate recovery to the exact attempt instead of selecting an arbitrary draft.

## 2. Existing project entry points and intake

- Coordinate with [#615](https://github.com/rreganjr/Requel/issues/615) on Project tools. **Import from a document** opens the document mode. **Expand from an idea** opens idea mode. **Add a domain** opens the existing project domain picker and keeps its existing permission checks, applied domains, and refresh behavior. Retain the existing sidebar **Import project XML** entry and its create-from-XML flow.
- Keep the current import route and honor existing links, including `?mode=idea` and links directly to a review session. Synchronize the visible selected state with the active source mode. Store form values per mode so an idea and document fields cannot overwrite one another when switching tabs.
- Lead with actionable sessions. Show the source, source type, and a direct action for **To review**, **Ready to apply**, or a recoverable failure. Use current session data, including the #614 exclusions for unchanged candidates, to determine which items need attention. Preserve the Project brief's direct resume links.
- In document mode, offer **Upload a file** or **Paste text**, show the source title and its default, and require **Extract requirements** to start processing. Pasted text requires a source title. Explain that using the same title within the project identifies a revision of the source. Preserve supported types, server limits, provenance matching, per-project AI availability, and permission checks. In idea mode, lead with the idea, allow an optional source title, and start with **Draft requirements**. Reuse the same source controls in the wizard where their requirements match.

## 3. Shared review and applying changes

- Use a searchable candidate list and one selected-item inspector. Provide review-state, update, inferred, and unchanged filters when relevant, and keep per-type grouping and scoped bulk decisions available. The inspector shows proposed content and type-specific fields, a source excerpt or inferred assumption, and **Current / Proposed** for a matched document revision. Keep the existing warning when a cited excerpt cannot be verified. The document/idea layout must also preserve the shared model-proposal route and its model-specific evidence, edits, and dependencies.
- Replace user-facing **Accept** and **Reject** with **Include** and **Exclude** while preserving the server's decision values. Keep edits and decisions saved to the session, reflect success only after the response, and keep failures visible and retryable. A pending item remains available for later review. Preserve read-only access for viewers without project edit permission.
- Use a single persistent **Apply changes** action with a preview of expected additions and updates. Exclude unchanged and already-applied items from the preview. Preserve the existing apply order, source upserts, dependency linking, and handling for conflicts, ambiguity, refusals, and failures. The result must show the actual outcome separately from the preview.
- Support the mockup's **return to review the rest** behavior explicitly. The current backend can delete the session after applying an included subset even when other candidates are pending. Add an opt-in partial-review apply behavior for the redesigned idea/document flow. Retain actionable pending candidates, keep terminal outcomes recorded, and keep unresolved conflicts reachable. Clear completed sessions through the existing completion/discard behavior. Keep legacy and model-proposal callers on their existing apply contract unless they elect to retain pending candidates.
- Make the resumed session, list status, and Project brief agree about pending, accepted-but-unapplied, already applied, and unresolved candidates. Offer **Continue review** when work remains and **Back to project** on completion. Preserve the confirmation for leaving with unapplied selections, and give the user a clear way to leave and resume. Discard continues to remove the review session and its decisions. Applied changes stay in the project.

## 4. Implementation sequence

1. Rework the project wizard around a draft form and conditional step sequence. Keep project editing intact. Verify that no project, domain, tag, or import writes occur before the final action.
2. Extract the shared source controls as needed. Update import mode routing, file staging, the session list, and Project tools entry points after #615's overview changes.
3. Build the shared candidate list, inspector, and apply bar around the existing session DTOs. Add the opt-in partial apply contract and update resume indicators together. Preserve the source and model proposal semantics.
4. Match the mockups using the existing Requel theme and accessible controls. On narrow screens, show one candidate pane at a time and keep review actions reachable. Use clear focus targets when moving between wizard steps and between the list and candidate detail.

## Verification

- Cover Empty, Domain, Idea, and Document paths. Verify final-action-only creation, Back and Cancel, edited suggestions, empty tags, unavailable AI, failed setup after creation, failed import start with input recovery, and repeat submission. Confirm an existing project can still be edited and XML project import still works.
- Check both existing-project import entry links, selected-mode styling, mode-local drafts, staged uploads, pasted-text validation, re-import with the same source title, and existing domain cueing and permissions.
- Verify through the shared review tests that decision changes survive reload, an idea's assumptions and a document's revision comparison remain visible, unchanged items stay out of apply totals, and applying a subset preserves actionable pending work. Check that a later apply cannot reapply completed work and that model proposals still work.
- Manually check both themes and narrow widths. Walk from a new idea and a new document into review, then apply a subset and resume. Verify the result counts and the project items changed. Repeat from **Expand from an idea** and **Import from a document** in Project tools.

## Locked decisions

### At review (Ron), December 21, 2026

1. **The final wizard button is the only action that creates anything.** No project, domain, tag, or import write happens before it.
2. **XML project import stays in the sidebar.** It is not a wizard starting point.
3. **Retry without a request identity in the command stack.** After the project is created the wizard holds its id and never calls create again; a retry runs only the step that failed. Project names are unique, so a repeated create is refused by the server anyway. For an import whose start response was lost, the wizard looks for a session it just started in that project, by source title and time, before starting another.
4. **Applying a subset keeps the session.** The apply command takes an opt-in flag. With it, applied candidates are marked applied, pending ones stay for later review, and the session is removed only when nothing actionable is left. Callers that omit the flag, including model proposals, behave as today.
5. **A candidate gains an applied state** beside pending, accepted, and rejected, so a resumed session never reapplies finished work.
6. **Include and Exclude replace Accept and Reject in the UI only.** The server's decision values keep their names.
7. **13 points.**

## Out of scope

- The domain preview on Starting point and in Add a domain (#644). This ticket keeps the existing picker.
- Model proposal review beyond keeping it working on the shared route.
- Any change to extraction, drafting, or matching.

## Risks

- **A server contract changes under three callers:** document import, idea drafts, and model proposals. The opt-in flag keeps the other two on today's behavior; the tests run all three.
- **The applied state** is stored with the candidate. The `decision` column is an unconstrained `varchar(16)`, so a new value needs no migration, but every reader of that column must handle it: the session list, the Project brief's actionable-import check, and the gateway.
- **Recovery after a partial failure** is the part users will hit least and notice most. The wizard must say plainly that the project exists and which step failed.
- **A selected file is lost on reload.** The recovery state says so and asks for the file again.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| Starting point is first; Empty and Domain go to Project details; Idea or document adds Source; Tags is last and optional | Wizard specs for the four paths, with Back and Cancel |
| Idea text and a filename suggest editable details; the final action creates once, applies setup, and opens the import session; a failed follow-up leaves a usable project and a retry | Final-action-only spec; failed setup, failed import start, and repeat-submission specs |
| Project tools has direct document, idea, and domain entries; the right mode opens; existing reviews resume; an explicit action starts processing | Entry link and mode specs; staged upload and pasted-text validation |
| The shared review shows evidence, assumptions, or current and proposed; Include and Exclude save; Apply changes reports the outcome and keeps remaining candidates | Review specs: decisions survive reload, subset apply keeps pending work, a later apply does not reapply |
| Existing review links, source matching, domain and tag behavior, XML import, and model proposal evidence remain; keyboard, themes, narrow layouts | Re-import with the same title; XML import; model proposal specs; the manual pass |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #615 (Project tools) and #643.
- **Hands off to:** #637 replaces the domain choice on Starting point and the **Add a domain** picker with its shared preview.
- **Touches:** Backend and frontend. The opt-in partial apply changes the import session contract in `modules/**`, so the gate includes `mvn clean verify`. Confirm at ticket review whether retaining pending candidates changes stored session data and needs a migration.
- **Existing Playwright coverage to update in the same PR:** `form-wizard`, `projects`, `document-import-503`, `document-import-563`, `draft-from-idea-511`, `domains-516`, `propose-model-587`; page objects `FormWizardPage`, `wizard`, `ProjectsPage`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
