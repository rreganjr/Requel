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

## Locked decisions

### At review (Ron), December 21, 2026

1. **Open text is a third question type** beside Yes / No and Multiple choice, authored in #646's editor. Its default behavior is **Save as context**.
2. **The answer is stored as a position on the question's issue.** A new position type holds the answer text and, when the question maps to a field, the item it filled. Choosing it resolves the issue, the way an option position resolves a fixed question. It is carried in `project.xsd`.
3. **One mapping to start with:** the name of a stakeholder without an account. The mapping is a typed destination on the question in the domain format, not free text, so more destinations can be added later without changing the model.
4. **The user reviews before anything is added.** In the Open Issues panel (#622) the choices are **Save answer only** and **Save answer & add stakeholder**. If a stakeholder with that name exists, the existing record is offered for confirmation in place of a duplicate.
5. **One transaction.** The resolution, the answer, and the item link or creation are saved together. A failure keeps the issue open with the answer still in the box. A repeated submit cannot create a second item.
6. **Permissions.** Save answer only needs the permission that resolves the issue. Adding the stakeholder also needs stakeholder edit permission; without it, only Save answer only is offered.
7. **The answer is plain text with a length limit,** validated on the server with the destination field's own rules when it is mapped.
8. **An open-text issue is identified by the domain and the question's stable id,** so a republished domain or an export and import does not raise it twice.
9. **8 points.** Server and frontend, with a migration and `project.xsd` and `domain.xsd` changes.

## Out of scope

- Turning a broad answer into several suggested items. That would reuse the drafted-requirements review and is a later ticket.
- Mapping destinations other than a stakeholder's name.
- Editing an answer after the issue is resolved, other than by reopening the issue the usual way.

## Risks

- **A new position type** touches the same places #613 does: the positions table or a child of it, the resolve command registration, export, import, and `project.xsd`. Follow #613's pattern and add the round-trip test.
- **Deduplication.** Existing domain issues are deduplicated by option reference, and an open-text question has no options. Decision 8 is the replacement; test a domain update that re-raises nothing.
- **The #622 panel is read-only for every other issue kind.** This is the first write inside it. Keep the form in the per-kind template so the table and the other kinds are untouched.
- **Migration numbering.** #611, #613, #646, #648, and #649 also take migrations.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| The editor offers Open text with Save as context as the default and an optional field mapping | Editor specs for the third type and its mapping |
| The answer is retained with its question, saved as context or mapped to a stakeholder's name; Open Issues shows the proposed item and offers save only or save and add; failed or repeated submissions stay consistent | Answer tests: context only, valid mapped item, invalid data, repeat submission, stale issue |
| A matching stakeholder is offered for confirmation in place of a duplicate | Answer test with an existing stakeholder of the same name |
| The answer and item link survive export and import and a later domain update | Project XML round trip; a domain update after answering |
| Keyboard and narrow layouts in the answer review | Keyboard and focus checks in the panel; narrow layout |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026, when #637 was split.

- **Lands after:** #646 (the editor), #645 (stakeholders without accounts in the domain format), #622 (the inline panel template and the `issue` link), and #631.
- **Hands off to:** None.
- **Touches:** Backend and frontend. A Flyway migration for the answer and mapping; `domain.xsd` for the question type; `project.xsd` and the JAXB mapping, with a round-trip test, for the answer kept on a resolved issue. The gate includes `mvn clean verify` and a MySQL IT.
- **Existing Playwright coverage to update in the same PR:** `domain-answer-515`, `open-issues`.
- **Still to write before coding:** nothing.
