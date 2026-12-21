# #647 Open-text domain questions with answer review in Open Issues implementation plan

https://github.com/rreganjr/Requel/issues/647

Target release **2.3**. Base implementation on `release/2.3`. Part 4 of 4 of the Domains epic [#637](https://github.com/rreganjr/Requel/issues/637). The overall design is in [637-domains-redesign-plan.md](637-domains-redesign-plan.md). This plan carries the parts this ticket delivers.

## Summary

Add an open-text question type to domains. The written answer is kept with its question and can fill a field on a project item that the user reviews before it is added, starting with the name of a stakeholder without an account.

The approved mockups are attached to #637 and available locally in `tmp/domains-ux/`.

| View | Mockup |
| --- | --- |
| Question type chooser | `07-add-domain-question.png` |
| Open-text answer behavior and explicit field mapping | `09-open-text-question.png` |
| Review of a stakeholder proposed from an answer | `10-review-text-derived-item.png` |

## Scope

- Add an open-text question type with **Save as context** as the default. Persist the written answer with the resolved project issue. Add an optional **Fill a field** mapping to the draft definition. Start with the name of a stakeholder without an account, as in the approved mockup. Use a typed destination and the project's normal field validation. The mapping gives the answer one explicit purpose and preserves the original response text.
- Give an open-text issue a stable identity based on the domain and question, with the originating version and mapping recorded when it is raised. Update the current option-reference deduplication to cover questions without options. Keep the displayed prompt and mapping consistent if the domain is republished or the project is exported and imported.
- In Open Issues, add the answer review to #622's inline discussion panel through its per-kind panel template, and link to a question with its `issue=<issue id>` parameter. Show the derived item before applying it, and offer **Save answer only** or **Save answer & add stakeholder**. If a matching stakeholder exists, present the existing record for confirmation to avoid duplicates. Follow the stakeholder behavior in #631 and check the issue-resolution and item permissions on the server. Keep answer-only available to users who may resolve the issue.
- Save the resolution, response, and approved item link or creation together. A failed creation keeps the issue open and the answer available for correction. Guard duplicate submissions and stale issue state so retrying cannot create a second item. Expose actionable errors in the inline panel. Treat free-form suggestions from broad answers as a future use of the drafted-requirements review flow.

## Verification

- Answer open text with context only, with a valid mapped item, with a matching existing stakeholder, and with invalid data or insufficient item permission. Verify the answer and item link through a project XML round trip, repeat submission, a stale project issue, and a subsequent domain update.
- Check keyboard navigation and focus in the preview, editor, publish review, and Open Issues review. Check readable narrow layouts and clear loading, success, and error states.

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026, when #637 was split.

- **Lands after:** #646 (the editor), #645 (stakeholders without accounts in the domain format), #622 (the inline panel template and the `issue` link), and #631.
- **Hands off to:** None.
- **Touches:** Backend and frontend. A Flyway migration for the answer and mapping; `domain.xsd` for the question type; `project.xsd` and the JAXB mapping, with a round-trip test, for the answer kept on a resolved issue. The gate includes `mvn clean verify` and a MySQL IT.
- **Existing Playwright coverage to update in the same PR:** `domain-answer-515`, `open-issues`.
- **Still to write before coding:** the locked decisions, out-of-scope list, risks, and a mapping from each acceptance criterion to its check, as the 2.2 plans have.
