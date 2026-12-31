# #637 Domains catalog, application, and authoring: epic overview and plan

https://github.com/rreganjr/Requel/issues/637

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are attached to the issue and available locally in `tmp/domains-ux/`.

## Summary

Give users one preview for browsing a domain, choosing it for a new project, and adding it to an existing project. Add a versioned domain editor for administrators. Fixed answers add predefined sets of items and can raise follow-up questions. Open-text answers can be saved as context or used to fill a specific field on an item the project user reviews before adding.

| View | Mockup |
| --- | --- |
| Searchable domain catalog | `01-domain-catalog.png` |
| Starter items in an existing-project preview | `02-domain-starter-preview.png` |
| Question and answer effects in the new-project wizard | `03-domain-question-preview.png` |
| Applied domains and available updates | `04-project-domains.png` |
| Review before applying a newer version | `05-review-domain-update.png` |
| Domain editor and versioned draft | `06-domain-editor.png` |
| Question type chooser | `07-add-domain-question.png` |
| Items and follow-ups attached to one answer | `08-configure-answer-items.png` |
| Open-text answer behavior and explicit field mapping | `09-open-text-question.png` |
| Review of a stakeholder proposed from an answer | `10-review-text-derived-item.png` |

## 1. Catalog, project setup, and updates

- Keep `/domains` and `/domains/:key` and the existing signed-in catalog access. Use the shared filter patterns from #632. Show descriptions, versions, starter item counts, and initial question counts. Add summary fields derived from the same base-set and top-level-question logic as the detail API. Keep the existing total counts for API callers. Keep the administrator's existing visibility controls and hidden-domain filtering.
- Reuse the preview across the catalog and the two project flows. Show **Included at setup** by entity type and **Questions after setup** with expandable answers, their item bundles, and follow-up questions. Previewing an answer expands its effects. The choice that applies the answer is made later in **Open Issues**.
- Coordinate with #619. **Use this domain** selects it in the new-project draft, and **Create project with domain** applies it at the existing commit point. Keep the selected domain while navigating Back. Show the domain and version under review and ask the user to review again if the available version changes before creation or apply.
- Coordinate with #615. Open **Project Domains** from Project tools and show applied versions, available updates, entries available to add, and applied domains that are missing from the server. Preview the selected definition before **Add to project**. Keep the existing `AddDomain` command and permissions. Bind confirmation to the reviewed version in the server command, with compatibility for callers that omit an expected version.
- **Review update** shows the applied and available versions and describes the existing matching and gap-filling behavior. Explain that the update can raise new questions and report differing scenario steps through Open Issues. On add or update, show the actual new and matched item counts and initial questions raised, link to Open Issues, and refresh the project summaries. Use in-flight feedback and keep failures in context so users can retry safely.

## 2. Domain editor and publishing

- Use the existing domain-loading administrator permission for authoring. Open a persisted draft based on the active domain, with sections for **Details**, **Starter items**, and **Questions**. Allow saving and previewing the draft before **Review & publish**. Use draft revisions and check the published base version so simultaneous edits or an intervening CLI upload cannot overwrite newer work silently.
- Publish a validated draft as the next domain version using the same validation and installation path as XML loading. Reuse `DomainFileChecker` and the domain loader rather than introducing a separate graph on the server. Keep the active version available until a publish succeeds. The publish review shows the version change, item and question changes, and references that affect outstanding project questions.
- Keep existing domain files, stable option IDs, and prior option references usable. Generate stable IDs for newly authored questions and answers. Preserve legacy positional option references or flag incompatible edits at publish with the affected question and answer. Require deliberate handling of removed or repurposed options so an outstanding issue cannot silently apply an unrelated bundle. Preserve existing hide/show, XML loading, CLI validation, and project update behavior.

## 3. Fixed questions and their item bundles

- Keep `DomainQuestion` severity and the question tree. Offer **Yes / No** with two fixed labels and **Multiple choice** with one selection from author-defined answers. Give each answer its own items and follow-ups. Let authors pick items from the domain or create them in context. Make it clear whether an item goes in the starter set or in an answer bundle, including what happens when its last answer reference is removed.
- Reuse the existing goal, actor, story, use case, scenario, and glossary item shapes. An actor item carries the Person or System kind that #611 adds to the domain format. A scenario carries its steps. Extend the domain format, read models, and bundle copier for solution model elements and their relationships and for stakeholders without accounts. Use normal project creation and matching rules and ensure each relationship has eligible endpoints when its bundle is applied. A stakeholder added from a domain is a project record without an account assignment. Check the applicable type and issue permissions before changing the project.
- Reuse `ApplyDomainOptionPosition` and the existing resolution command for fixed choices. Apply the chosen bundle and follow-up questions in the project through the existing transaction and provenance mechanisms. Preserve existing handling of related items and scenario differences when items match.

## 4. Open-text questions

- Add an open-text question type with **Save as context** as the default. Persist the written answer with the resolved project issue. Add an optional **Fill a field** mapping to the draft definition. Start with the name of a stakeholder without an account, as in the approved mockup. Use a typed destination and the project's normal field validation. The mapping gives the answer one explicit purpose and preserves the original response text.
- Give an open-text issue a stable identity based on the domain and question, with the originating version and mapping recorded when it is raised. Update the current option-reference deduplication to cover questions without options. Keep the displayed prompt and mapping consistent if the domain is republished or the project is exported and imported.
- In Open Issues, add the answer review to #622's inline discussion panel through its per-kind panel template, and link to a question with its `issue=<issue id>` parameter. Show the derived item before applying it, and offer **Save answer only** or **Save answer & add stakeholder**. If a matching stakeholder exists, present the existing record for confirmation to avoid duplicates. Follow the stakeholder behavior in #631 and check the issue-resolution and item permissions on the server. Keep answer-only available to users who may resolve the issue.
- Save the resolution, response, and approved item link or creation together. A failed creation keeps the issue open and the answer available for correction. Guard duplicate submissions and stale issue state so retrying cannot create a second item. Expose actionable errors in the inline panel. Treat free-form suggestions from broad answers as a future use of the drafted-requirements review flow.

## Verification

- Extend the existing domain API, loader, XML format, and browser coverage, including `DomainApiIT`, `DomainLoaderIT`, `AddDomainIT`, and `DomainOptionApplyIT`. Check catalog counts, empty and hidden domains, both preview entry points, versions unavailable on the current server, and preview/apply version conflicts. Verify base items, matching, counts, and links to questions after adding or updating.
- Verify draft save, preview, conflicting saves, validation failures, and publishing over an existing version. Check that an existing CLI-loaded domain can be edited, previous option IDs still resolve, incompatible edits are surfaced, and legacy XML continues to load and round-trip.
- Exercise both fixed question types, shared bundle items, nested follow-ups, scenario dependencies, model relationships, and stakeholders without accounts. Exercise user permissions and confirm a refused bundle leaves the project consistent.
- Answer open text with context only, with a valid mapped item, with a matching existing stakeholder, and with invalid data or insufficient item permission. Verify the answer and item link through a project XML round trip, repeat submission, a stale project issue, and a subsequent domain update.
- Check keyboard navigation and focus in the preview, editor, publish review, and Open Issues review. Check readable narrow layouts and clear loading, success, and error states.

## Delivery

#637 is an epic. Four tickets deliver it, in this order, each with its own branch, PR, and plan.

| Ticket | Delivers | Sections above | Size |
| --- | --- | --- | --- |
| #644 | Catalog, shared preview, Project Domains, and update review | 1 | 8 |
| #645 | Domain format and bundle copier for model elements, relationships, and stakeholders without accounts | 3, second and third bullets | 5 |
| #646 | Draft authoring, fixed questions, and publishing | 2, and 3 first bullet | 13 |
| #647 | Open-text questions and their review in Open Issues | 4 | 8 |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #611 (actor kind in the domain format), #615, #619, #622, #631, #632, and #643.
- **Touches:** Backend and frontend, with schema and format changes the sections above imply but do not list: Flyway migrations for persisted drafts and open-text answers; `domain.xsd` and `doc/guides/DOMAINS.md` for the new bundle item types and the open-text question type; `project.xsd` and the JAXB mapping, with a round-trip test, for the answer kept on a resolved issue. The gate includes `mvn clean verify` and a MySQL IT for the new tables.
- **Existing Playwright coverage:** `domains-514`, `domains-516`, `domain-answer-515`. Each ticket's plan lists its own.
- **Decide at ticket review:** each ticket's plan lists its own decisions.
