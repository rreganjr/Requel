# #626 Prose-first Story page implementation plan

https://github.com/rreganjr/Requel/issues/626

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are in `tmp/story-ux/`.

## Summary

Stories can contain several paragraphs of narrative and can stand on their own before any goals, use cases, or scenarios are linked. Open saved stories on **Story**, with the full prose readable for viewers and the existing multiline editor ready for users who can edit. Give related items their own tabs so they stay easy to find alongside the narrative.

| View | Mockup |
| --- | --- |
| Read-only Story with the primary actor under the title | `05-story-prose.png` |
| Editable Story with a primary actor selector | `06-story-edit-prose.png` |
| Traceability with **Used in use cases** | `02-story-traceability.png` |
| Primary and additional actors | `07-story-actors.png` |

## 1. Story landing and editing

- Keep `/projects/:name/stories/:id` as the saved Story route. Default to **Story**, with **Traceability**, **Actors**, and **Notes & issues** alongside it. Use the shared editor shell for the breadcrumb, key, review status, and existing item actions. Keep the current Story list and creation wizard entry points working.
- Use `canEdit('Story')` for the two landing states. Viewers see the full prose with readable line lengths and saved paragraph and line breaks. Render the narrative as plain text. The reader includes the primary actor under the title when assigned. Editors land directly on the current name, story type, primary actor selector, and multiline Story text form with **Save story**.
- Reuse the existing form, validation, terms-used display, review action, and `EditStory` save path. Keep the saved story text in its existing field and preserve the editor's multiline behavior. Retain unsaved changes when switching tabs and use the existing dirty guard when leaving the story. Keep the optimistic-lock recovery and background refresh behavior so a failed save or server update leaves the user's draft available.

## 2. Relationships and actors

| Section | Source and behavior |
| --- | --- |
| **Goals served** | Show `story.goals` as a simple list of the outcomes linked to the story. Keep the existing add, open, and remove actions. |
| **Used in use cases** | Show `story.referencedBy` entries of type `UseCase`. Apply that same filter to counts and empty states. The breadcrumb gives the owning project context. Keep **Add to use case**, links to the use case, and removal of the use case association. |
| **Linked scenarios** | Show `story.scenarios` as links in saved order. Keep the existing create, link, and unlink flows. Open a scenario in its existing editor. The stored links still supply the requirements report's scenario-based acceptance criteria. |

- The **Actors** tab shows the assigned primary actor first and additional actors in a separate list. Open existing actor pages when a valid destination is available. For editors, primary actor changes happen in the Story form, and additional actors use the existing add and remove actions. Render a clear empty state for each list.
- Use existing permission checks for relationship changes. Refresh the relevant rows and counts after a successful change and retain the current feedback when a change fails. The read-only views keep their navigation links.
- Move the existing story annotation section under **Notes & issues**. Keep its permissions, review behavior, and links into annotations. Make tabs and links keyboard-operable, and let the form fields and relationship rows wrap at narrow widths.

## Verification

- Open a multi-paragraph story as an editor and a read-only viewer. Verify paragraph breaks, the full text, Story as the default tab, and the correct controls for each role. Edit and save multiple paragraphs. Check switching tabs, browser Back, validation, a failed save, and a concurrent update with unsaved text.
- Open a story with both its owning project and a use case in the reference data. Verify **Used in use cases** lists and counts the use case, and exercise adding and removing one. Confirm the **Goals served** list displays and updates its own links.
- Verify **Linked scenarios** retains ordering, links to existing editors, and supports creating, linking, and unlinking a scenario. Check the requirements report still uses the stored scenario links for acceptance criteria.
- Check an assigned and unassigned primary actor, additional actor actions, annotation links, review actions, and stories with no relationships. Verify keyboard focus, both themes, and a narrow layout.

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #625 (tab support in the shared editor shell) and #643.
- **Hands off to:** #627 and #630 reuse the permission-based reader or form landing. Build it in the shared editor shell.
- **Tabs:** Tabs use the `tab` query parameter through the tab support the first entity-page redesign to land adds to the shared editor shell (#625 in the planned order).
- **Touches:** Frontend only.
- **Existing Playwright coverage to update in the same PR:** `stories`, `story-criteria-578`, `dirty-guard`; page object `StoryEditorPage`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** the locked decisions, out-of-scope list, risks, and a mapping from each acceptance criterion to its check, as the 2.2 plans have.
