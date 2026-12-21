# #615 Project brief implementation plan

https://github.com/rreganjr/Requel/issues/615

## Summary

Redesign the landing page at `/projects/:name` around three things people do when opening a project: pick up work that needs attention, check its status, and find artifacts or project tools. Replace the current grid of tall panels with a single top-to-bottom reading order. Use the approved Project brief mockup for layout and hierarchy. Its project name and counts are sample data.

The local review mockup is `tmp/project-overview-ux/01-project-brief.png`.

## 1. Header and needs attention

- Show the project name, description when present, and project-scoped search. Allow long titles and the action row to wrap.
- Give **Edit project** a direct button to `/projects/:name/edit` for users who can edit. Keep **Delete project** alongside it as a red outlined button, gated by the existing project delete permission. Reuse the existing confirmation, export-before-delete option, version check, and return to Projects after successful deletion.
- Merge the open-issue summary and derived next actions into **Needs attention**. Show the blocking and total open counts together and link to Open issues. Preserve first-goal and first-stakeholder prompts when applicable. Show a quiet empty state when there is no work to surface.
- Keep a direct link for each import that has actionable candidates. Preserve the current distinction between pending candidates and accepted changes waiting to apply, including the handling for unchanged candidates in #614. Pending import rows link to the individual session and keep the imported document or draft label.

## 2. Review status and traceability coverage

Keep **Review status** as a compact strip with the current draft, in-review, approved, and changed-since-approval counts. Expose the existing per-type breakdown through a **Review details** disclosure and preserve its artifact links and changed filters. Treat changed-since-approval as a separate indicator. The bar segments represent the three review states.

Add **Traceability coverage** immediately below Review status. Use a compact proportional bar and a text count such as “5 of 24 with gaps” for each assessed type. Use **View traceability** to open the existing `/projects/:name/traceability` page with the full goal matrix, gap entries, and filters.

| Row | Current gap kinds |
| --- | --- |
| Goals | `GOAL_NOT_REALIZED` |
| Stories | `STORY_WITHOUT_GOAL`, `STORY_NOT_IN_USE_CASE` |
| Use cases | `USE_CASE_WITHOUT_GOAL`; include `USE_CASE_NOT_REALIZED` when a solution model exists |
| Actors | `ACTOR_NOT_USED` |
| Scenarios | `SCENARIO_NOT_IN_USE_CASE` |
| Stakeholders | `STAKEHOLDER_WITHOUT_GOAL`, excluding assistant stakeholders from the eligible total |
| Solution elements | `ELEMENT_WITHOUT_USE_CASE`, when a solution model exists |

- Calculate coverage from the unfiltered rules in `TraceabilityService`. Count each affected entity once per type, even when it appears in several gap kinds. The remaining segment means **No reported gaps**. Preserve the existing handling for constraint goals, goals realized through refining goals, nested scenarios, and solution-element ancestor roll-up.
- Read contract (this settles the release plan's open decision in favor of a new read, shared with #617): `GET /api/projects/{name}/traceability/summary` returns per-type `entityType`, `eligibleCount`, and `withGapsCount` in one fixed order, the Coverage order in the #617 plan. This page arranges its rows in the mockup's order by `entityType` and does not rely on the response order. Use the same project read authorization as the detail route. Derive both detail and summary from the same gap checks, retaining the existing detail DTO and avoiding constructing or shipping the goal matrix for the overview.
- Load coverage independently of the overview. Show loading, no eligible entities, or unavailable states as appropriate and keep the Traceability link available. Omit zero-denominator bars and avoid presenting failed or missing data as zero gaps. If the selected project changes before a response arrives, discard the old response. Refresh after a domain change that modifies traced artifacts.
- Let bars wrap into fewer columns as space narrows. Put the counts in text and use color only as a second cue. Preserve keyboard access, focus indicators, and contrast in both app themes.

## 3. Artifacts and Project tools

- Keep all 11 existing counts as compact links, including zero counts. Follow the mockup order: Goals, Stories, Use cases, Stakeholders, Actors, Scenarios, Steps, Model, Glossary, Dictionary, Reports. Preserve the existing routes and count definitions.
- Put **Import requirements** and **Export project XML** first in **Project tools**. Import opens the existing flow for a document or an idea. Export uses the authenticated project XML download, preserves the filename and error feedback, and replaces the export entry in the saved-project editor. Sidebar XML import still creates a project.
- Keep Baselines, Assistants, Domains, Corpus analysis, References, and Project notes & issues visible as labeled entries. Later tickets retarget entries in this list: #619 splits Import requirements into its document, idea, and domain entries, #638 gives Assistants its own destination, #639 renames Corpus analysis to Consistency review, and #640 gives References its own page. Build Project tools as a list of labeled entries those tickets can retarget without reworking the layout. Open Baselines at its existing route. Use in-page disclosures or sections for the existing tools that are currently embedded in the overview. Carry over their permissions, controls, feedback, and refresh behavior. Follow the full-page mockup's order and use one column on narrow screens.
- Preserve links into `#annotations` from Open issues and search. Expand the project annotation section before scrolling when the fragment is present, including when the app shell owns the scroll container.

## 4. Implementation sequence

1. Add the Java summary read and integration coverage alongside the existing Traceability service and controller. Verify that the detail endpoint, gateway, CLI, and MCP still use their current contract.
2. Rework `project-workspace.ts` into the new reading order. Reuse existing Angular components and permissions, and use Requel's Figtree and the `--p-*` and `--rq-*` theme tokens (Optimus UI after #643) for spacing, colors, focus, and light/dark themes.
3. Add the summary model and read to the Angular traceability service. Connect the two status sections and preserve artifact, import, and annotation navigation.
4. Move XML export into the overview. Reuse the blob download path and consolidate filename and object-URL handling where the existing editor and delete dialog duplicate it.
5. Verify the layout against the approved mockup and check the behavior below.

## Verification

- Extend `TraceabilityIT` with an entity that has two gaps, a constraint goal, a goal realized through refinement, an assistant stakeholder, and projects with and without a solution model. Compare the summary with the distinct entities in the unfiltered detail response. Check project-read authorization and unknown-project handling.
- Update workspace specs for the action locations, role gating, review disclosure and changed links, zero-count artifact links, actionable imports, and coverage loading, failure, and project navigation. Retain the #614 annotations regression. Update XML export and delete specs for successful download, API error, confirmation, and role behavior.
- Manually check a populated project, a new or empty project, and a read-only project in desktop and narrow layouts, in light and dark themes. Tab through the header and drilldowns. Export a project from Tools and verify the XML download. Open and cancel Delete, then verify confirmation on a disposable project. Open Traceability and compare each bar with the corresponding gaps. Follow an existing project notes or issue link into the overview.

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #643 (Optimus UI on Angular 22).
- **Hands off to:** #617 reuses the summary read. #622 retargets the required-issue link to `scope=required`. #619, #638, #639, and #640 retarget Project tools entries. #632 owns project search in the header.
- **Touches:** Backend and frontend. The summary read changes `modules/**`, so the gate includes `mvn clean verify`. No migration or XML format change.
- **Existing Playwright coverage to update in the same PR:** `projects`, `delete-project`, `annotations`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** the locked decisions, out-of-scope list, risks, and a mapping from each acceptance criterion to its check, as the 2.2 plans have.
