# #630 Actors redesign implementation plan

https://github.com/rreganjr/Requel/issues/630

Target release **2.3**. Base implementation on `release/2.3`. The approved mockups are in `tmp/actor-ux/`.

## Summary

Make it easy to scan the project's actors, read an actor's description, and see how the actor participates in a story or use case. Follow the permission-based reading and editing pattern from Stories (#626) and Goals (#627).

| View | Mockup |
| --- | --- |
| Actors directory with usage counts and review status | `01-actors-directory.png` |
| Read-only Actor description | `02-actor-overview.png` |
| Actor editor | `03-actor-editor.png` |
| Goals and usage with context-specific actor roles | `04-actor-traceability.png` |

## 1. Actors directory

- Keep `/projects/:name/actors` and the **New actor** wizard, on the shared list layout and restorable list state from #632. Lead with the actor name and a short description, with the actor's Person or System kind from #611 beside the name. Show distinct use case and story counts under **Used in**, then the current review status and **Open actor**. Retain search by name, description, key, and creator, along with the current review filter and its URL state. Use saved usage for the counts and give an actor with no usage an explicit empty value.
- Add count fields to the existing actor summary read or reuse a project-scoped summary that returns them in bulk. Use the same membership rules as Actor Traceability. Deduplicate by entity type and ID and keep goals out of the directory's use case and story counts. Keep the list query bounded by project and avoid a detail request for each actor row. Preserve the existing read shape for API consumers through additive fields.

## 2. Actor reader and editor

- Keep `/projects/:name/actors/:id` and default to **Actor**. Provide **Traceability** and **Notes & issues** as direct tab destinations. Use the shared entity editor for the breadcrumb, key, review status, and existing item actions.
- With read access, show the full description with its paragraph breaks and a compact traceability summary. With edit access, open the current name and multiline description form directly, including the Person / System choice #611 adds to it. Show the kind to readers too. Use the existing form, terms-used display, review actions, save command, validation, and permission checks.
- Keep dirty changes through tab switches and preserve the existing navigation guard, save errors, and concurrent-update behavior. Put the existing annotation controls under **Notes & issues** and keep deep links and review blockers usable.

## 3. Actor traceability

- Group existing relationships as **Goals**, **Use cases**, and **Stories**. Show the role per story or use case, derived from its saved primary actor and additional actor associations. Match by actor ID even when the actor has been renamed. Count each related item once. Show **Primary actor** when both memberships apply, while retaining the information needed to manage the additional association separately.
- Use the source story and use case associations to resolve roles. The current Actor detail read supplies reference lists without role information. Add the minimal role data to the read and include primary assignments even if an older reverse-reference row is missing. Reuse or share that logic with the directory summary. Keep actor classification from #611 distinct from these per-item participation roles.
- Keep **Add goal**, **Add to use case**, and **Add to story** with the current add and remove commands. The latter two add the actor as an additional actor. Open the owning use case or story to change its primary actor. Keep removal controls scoped to actual goal or additional-actor links and ensure unlinking an additional connection preserves any primary assignment. Use typed IDs in selectors so a Story and Use Case with the same numeric ID stay independent.
- Refresh the affected lists and counts after association changes. Show an empty state for each group and keep available destination links visible to readers. Let keyboard users reach each item and action, and allow the directory and detail views to wrap on a narrow screen.

## Verification

- Open an actor as a reader and as an editor. Check the description, original form fields, save validation, review, annotations, tab navigation, and protection of an unsaved description during a background update.
- Create an actor through the existing wizard. Verify directory search, review filtering, usage totals, and behavior for a new actor with no references.
- Exercise an actor that is primary in one use case, additional in another, and linked to a story and a goal. Include a primary-only reference, both memberships on an item, and a Story and Use Case with the same ID. Confirm role labels, distinct counts, correct destinations, and that changing an additional association leaves the primary selection in effect.
- Check keyboard navigation, both themes, a narrow layout, and feedback for failed reads and association changes.

## Locked decisions

### At review (Ron), December 21, 2026

1. **Three tabs chosen by `tab=`:** Actor (the default), Traceability, and Notes & issues.
2. **Landing by permission,** using the shared landing from #626: a reader sees the description, an editor lands on the form.
3. **The Person or System kind from #611 shows in the directory, the reader, and the editor,** and the editor keeps #611's choice.
4. **Directory counts are distinct use cases and distinct stories,** including uses where the actor is only the primary actor. Goals are not in those counts.
5. **Role labels come from the story's or use case's own saved associations.** When an actor is both primary and additional on one item, the row shows Primary actor.
6. **Add to use case and Add to story add the actor as an additional actor.** The primary actor is changed on the story or use case itself.
7. **The counts and roles are additive fields on the existing actor reads.** Server and frontend; no migration.

## Out of scope

- Changing a story's or use case's primary actor from the Actor page.
- The actor kind itself (#611) and how it draws in C4.
- Merging duplicate actors.

## Risks

- **Counts and the Traceability tab must agree.** Both use one membership rule on the server; the test compares the directory count with the rows shown.
- **Primary-only usage** may have no reverse-reference row in older data. Section 3 says to derive it from the source associations; the test includes an actor that is primary and nowhere else.
- **A story and a use case can share a numeric id.** Selectors and row identity use the type with the id, or the key.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| The directory shows descriptions, distinct use case and story counts, and review status, with search, review filter, and the new actor wizard | Directory specs; create through the wizard; an actor with no usage |
| Actor opens by default; readers see the description and a traceability shortcut; editors land on the form; Notes & issues opens annotations | Role specs for the two landing states; annotation links |
| Traceability groups goals, use cases, and stories with Primary or Additional labels; directory counts match the rows, including primary-only | The actor that is primary in one use case, additional in another, and linked to a story and a goal |
| Permitted users link goals and add or remove additional associations; primary changes happen on the owning item | Add and remove specs; removing an additional link leaves the primary in place |
| The kind from #611 shows in the directory, reader, and editor | Kind specs for a Person and a System actor |
| Links, keyboard, both permission states, narrow widths; review, validation, and unsaved-edit protection | Keyboard and narrow checks; background update with an unsaved description |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026.

- **Lands after:** #611 (actor kind), #632 (list layout), #626 (reader or form landing), and #643.
- **Hands off to:** None.
- **Tabs:** Tabs use the `tab` query parameter through the tab support the first entity-page redesign to land adds to the shared editor shell (#625 in the planned order).
- **Touches:** Backend and frontend. The additive count and role fields change `modules/**`, so the gate includes `mvn clean verify`. No migration.
- **Existing Playwright coverage to update in the same PR:** `actors`; page object `ActorEditorPage`. These specs encode the current pages, so a redesign that leaves them alone fails in CI.
- **Still to write before coding:** nothing.
