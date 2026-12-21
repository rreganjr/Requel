# #639 Consistency review implementation plan

https://github.com/rreganjr/Requel/issues/639

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are attached to the issue and available locally in `tmp/corpus-analysis-ux/`.

## Summary

Present the existing corpus checks as **Consistency review**, a way to find requirements that repeat, disagree, or need a link. Put the whole-project run in Project tools and open scoped runs from the Goal or Use Case being reviewed. Show what will be compared, explain how each method works, and link the resulting issues to every item involved.

| View | Mockup |
| --- | --- |
| Whole-project Consistency review in Project tools | `05-project-consistency-review.png` |
| Searchable, grouped whole-project scope preview | `06-whole-project-scope.png` |
| Review launched from the Use Case reader | `07-use-case-consistency-review.png` |
| Review launched from the Goal page | `08-goal-consistency-review.png` |

## 1. Entry points and scope

- Coordinate with the Project brief [#615](https://github.com/rreganjr/Requel/issues/615). Replace its Corpus analysis entry with **Consistency review** and open it with the whole project selected. Give the review its own route under the project (proposed `/projects/:name/consistency-review`, with the root item in query parameters for a scoped review), so closing it can return to the Use Case or Goal URL it came from. Rename the on-demand group that #638 labels corpus analysis in Project checks. Use a concrete example to explain when to run it and tell users that findings appear as linked issues in **Open Issues**.
- Coordinate with the Use Case reader [#625](https://github.com/rreganjr/Requel/issues/625) and Goal page [#627](https://github.com/rreganjr/Requel/issues/627). Both land before this ticket and leave room for the action, so this ticket adds **Review consistency** to each saved item and opens the shared run UI with that item as the root. Keep the single-item AI review action separately available where it already exists. Closing the scoped review restores the active view, data, and invoking control.
- Use the existing `CorpusMembers` rules for the scope preview and for the run. The whole project includes goals, stories, actors, use cases, scenarios, steps reached through scenarios, and glossary terms. A use case includes its primary actor and primary, additional, and nested scenarios with their steps. A goal includes goals reachable through relationships in either direction and eligible items that directly refer to those goals. A use case encountered through a goal reference adds the use case itself.
- Add a read endpoint for the selected project and root using the existing root validation. Return stable type and ID pairs, display names, and authorized links or link inputs. Group and count items by type, deduplicate shared steps, and offer search and expandable groups for large scopes. Search and expansion affect the preview only. Reject roots outside the selected project and handle a root disappearing while setup is open.

## 2. Explain and start the review

- **Scan wording** uses the existing `CANDIDATES` mode to compare wording on the server and raise advisory issues for potential overlap or conflict. **Review with AI** uses `ANALYSIS` to review wording candidates and the selected set's index for duplication, contradictions, and missing relationships. Explain that AI findings require resolution and that each finding becomes one shared issue on the affected items.
- Before an AI run, show the selected scope and explain that the configured provider receives item names, excerpts, and text for selected candidates within the run limits. Link to **AI data handling** from [#638](https://github.com/rreganjr/Requel/issues/638). Use the server's availability reason where provided, and preserve the provider, redaction, and input-budget checks. When a scope is too large for AI, show the server reason and a route back to resume from a Goal or Use Case.
- Reuse the existing `CorpusAnalysisController` mode and scope contracts. Keep read access for preview and results and enforce the run permission server-side, using the established `Annotation[Edit]` check for work that writes issues. Keep the project and scope validation on both reads and runs. Show a clear submission state and guard repeat submission while a request is pending.

## 3. Results and shared issues

- Retain the latest result per scope and mode. Show the method, scope, run time, status, and open-issue count. Distinguish a clean completed run, no previous run, queued or running, failed, skipped, and cancelled states. Use the existing summary and error reason fields. Keep the chosen scope and method when going from setup to results.
- The current submit endpoint returns an empty 202 and the client polls for the latest run. Return the queued run ID as additive response data and offer a project-authorized read by ID for polling the exact run. Keep the existing latest-by-scope endpoint and asynchronous dispatch. Guard stale responses when the user switches projects, scopes, or modes. Show available retry or recovery based on the run state.
- Group participating finding rows by their shared annotation ID. Show an issue once, label its type and current state, and link to the participating items using their target type and ID. Resolve display labels with existing project data or a bulk read; keep a plain label where an item has no standalone page. Exclude findings without a live annotation from the open issue count. Add an **Open issue** link to the corresponding issue in [#622](https://github.com/rreganjr/Requel/issues/622) using its `issue=<issue id>` parameter, with the existing subject annotation route as a fallback where appropriate. Keep discussion and resolution in the existing annotations workflow.

## Verification

- Compare the scope preview with actual run membership for a whole project, a use case with shared steps and nested scenarios, and a goal linked in both directions with mixed referer types. Verify grouped counts, search, missing roots, and cross-project authorization.
- Start a review from the Project brief, the Use Case reader, and the Goal page. Confirm scope and return focus, including a selected scenario or a nondefault Goal tab. Verify the existing item-level AI review stays accessible in its original context.
- Exercise both methods, unavailable AI, insufficient permissions, a scope over the AI input budget, and concurrent runs from two sessions. Verify queued, running, completed, empty, failed, skipped, and cancelled results and that the submitted run ID remains associated with the correct view.
- Verify a shared issue attached to multiple items appears once, even when its participants span different types. Check resolution, missing links, and the path into Open Issues. Reuse existing corpus controller, scope, and relationship findings tests, then verify keyboard focus and a narrow layout.

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #615, #622 (the `issue` link), #625 and #627 (host pages with restorable state), #638 (Data handling), and #643.
- **Hands off to:** None.
- **Touches:** Backend and frontend. The scope preview read, the run ID on submit, and the read by run ID change `modules/**`, so the gate includes `mvn clean verify`. No migration expected.
- **Existing Playwright coverage to update in the same PR:** None covers corpus analysis today. Add one for a whole-project run and one scoped run. Update `use-cases` and `goals` for the new action.
- **Still to write before coding:** the locked decisions, out-of-scope list, risks, and a mapping from each acceptance criterion to its check, as the 2.2 plans have.
