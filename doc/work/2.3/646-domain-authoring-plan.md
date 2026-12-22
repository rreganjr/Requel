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

## Locked decisions

### At review (Ron), December 21, 2026

1. **A draft is stored as a domain XML document in a `domain_drafts` table,** in the same format the loader reads. Publishing runs `DomainFileChecker` and the domain loader on that document, the path a CLI upload takes. There is no second representation of a domain on the server.
2. **One draft per domain, shared by administrators.** It is not per user.
3. **Two guards against lost work.** Each save sends the draft revision it was based on, and a save against an older revision is refused. The draft records the published version it started from, and publishing is refused if a newer version has been installed since, for example by a CLI upload. The administrator then reloads from the current version or keeps editing and compares.
4. **Publishing installs the next version and removes the draft.** The current version stays active until the publish succeeds.
5. **New questions and answers get stable ids when they are created in the editor.** An edit that removes or repurposes an answer with outstanding project questions is flagged in the publish review and needs an explicit choice.
6. **The editor covers details, starter items, and fixed questions:** Yes / No and Multiple choice with one answer. Open text is added by #647.
7. **Authoring needs the existing domain-loading administrator permission.**
8. **13 points.** Server and frontend, with a migration for `domain_drafts`.

## Out of scope

- The Open text question type (#647).
- Editing a published version in place, or deleting a version.
- Per-user drafts, draft sharing rules, or a draft history.
- Authoring by anyone other than an administrator.

## Risks

- **Compatibility with outstanding project questions** is the hard part. A project that was asked a question under version 3 must still resolve it after version 4 is published. Decision 5 and the publish review exist for this; `DomainOptionApplyIT` gets cases for a removed and a repurposed answer.
- **A nested editor** (questions, answers, bundles, follow-up questions) is easy to make confusing. Follow the mockups' one-answer-at-a-time panel, and say plainly whether an item is in the starter set or an answer bundle.
- **The draft document can be invalid while it is being edited.** Save accepts an incomplete draft; preview and publish validate. Show validation results against the question or item they concern.
- **Migration numbering.** #611, #613, #647, #648, and #649 also take migrations.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| An administrator edits details, starter items, and questions in a draft, previews it, and publishes a new version; existing domains stay readable and prior choices usable | Draft save, preview, and publish tests; a CLI-loaded domain edited and published; previous option ids still resolve |
| Yes / No and Multiple choice; an answer adds items and raises follow-up questions; authors reuse or create items, including #645's types | Editor specs for both question types, shared bundle items, and nested follow-ups |
| A simultaneous edit or a CLI upload cannot silently overwrite newer work | Conflicting save test; publish after an intervening upload is refused |
| Publishing uses the XML validation and installation path; an edit that breaks an outstanding question is flagged | Validation failure tests; the removed and repurposed answer cases |
| XML and CLI loading, hide and show, and project updates keep working; keyboard and narrow layouts | `DomainLoaderIT`; legacy XML round trip; keyboard and narrow checks |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026, when #637 was split.

- **Lands after:** #644 (the shared preview) and #645 (the item types to author).
- **Hands off to:** #647 adds the Open text question type to this editor.
- **Touches:** Backend and frontend. Persisted drafts take a Flyway migration and a MySQL IT. The gate includes `mvn clean verify`.
- **Existing Playwright coverage to update in the same PR:** `domains-514`. Add one for edit, preview, and publish.
- **Still to write before coding:** nothing.
