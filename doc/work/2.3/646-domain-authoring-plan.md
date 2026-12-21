# #646 Author and publish domain versions in the app implementation plan

https://github.com/rreganjr/Requel/issues/646

Target release **2.3**. Base implementation on `release/2.3`. Part 3 of 4 of the Domains epic [#637](https://github.com/rreganjr/Requel/issues/637). The overall design is in [637-domains-redesign-plan.md](637-domains-redesign-plan.md). This plan carries the parts this ticket delivers.

## Summary

Let administrators edit a domain in Requel and publish it as a new version: details, starter items, and fixed-choice questions whose answers add items and raise follow-up questions.

The approved mockups are attached to #637 and available locally in `tmp/domains-ux/`.

| View | Mockup |
| --- | --- |
| Domain editor and versioned draft | `06-domain-editor.png` |
| Question type chooser | `07-add-domain-question.png` |
| Items and follow-ups attached to one answer | `08-configure-answer-items.png` |

## Scope

- Use the existing domain-loading administrator permission for authoring. Open a persisted draft based on the active domain, with sections for **Details**, **Starter items**, and **Questions**. Allow saving and previewing the draft before **Review & publish**. Use draft revisions and check the published base version so simultaneous edits or an intervening CLI upload cannot overwrite newer work silently.
- Publish a validated draft as the next domain version using the same validation and installation path as XML loading. Reuse `DomainFileChecker` and the domain loader rather than introducing a separate graph on the server. Keep the active version available until a publish succeeds. The publish review shows the version change, item and question changes, and references that affect outstanding project questions.
- Keep existing domain files, stable option IDs, and prior option references usable. Generate stable IDs for newly authored questions and answers. Preserve legacy positional option references or flag incompatible edits at publish with the affected question and answer. Require deliberate handling of removed or repurposed options so an outstanding issue cannot silently apply an unrelated bundle. Preserve existing hide/show, XML loading, CLI validation, and project update behavior.
- Keep `DomainQuestion` severity and the question tree. Offer **Yes / No** with two fixed labels and **Multiple choice** with one selection from author-defined answers. Give each answer its own items and follow-ups. Let authors pick items from the domain or create them in context. Make it clear whether an item goes in the starter set or in an answer bundle, including what happens when its last answer reference is removed.

## Verification

- Verify draft save, preview, conflicting saves, validation failures, and publishing over an existing version. Check that an existing CLI-loaded domain can be edited, previous option IDs still resolve, incompatible edits are surfaced, and legacy XML continues to load and round-trip.
- Exercise both fixed question types, shared bundle items, nested follow-ups, scenario dependencies, model relationships, and stakeholders without accounts. Exercise user permissions and confirm a refused bundle leaves the project consistent.
- Check keyboard navigation and focus in the preview, editor, publish review, and Open Issues review. Check readable narrow layouts and clear loading, success, and error states.

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026, when #637 was split.

- **Lands after:** #644 (the shared preview) and #645 (the item types to author).
- **Hands off to:** #647 adds the Open text question type to this editor.
- **Touches:** Backend and frontend. Persisted drafts take a Flyway migration and a MySQL IT. The gate includes `mvn clean verify`.
- **Existing Playwright coverage to update in the same PR:** `domains-514`. Add one for edit, preview, and publish.
- **Still to write before coding:** the locked decisions, out-of-scope list, risks, and a mapping from each acceptance criterion to its check, as the 2.2 plans have.
- **Decide at ticket review:**
  - Where drafts are stored and how a draft revision is checked against the published base version.
