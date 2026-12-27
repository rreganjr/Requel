# #688 An import keeps the glossary links of every item

https://github.com/rreganjr/Requel/issues/688

Branch `688-import-term-links` from `release/2.3`, PR to `release/2.3`. Size 1. No migration, and no
change to the export or `project.xsd`. Written on top of #630 and #633.

## Summary

A project's XML says which glossary terms each item is linked to. The import reads those links for
goals, stories, actors, solution elements and relationships, and drops them for use cases, scenarios,
steps and stakeholders. Restoring a baseline goes through the same import, so it drops them too.

## What the review found

- **The ticket is right about use cases, scenarios and steps.** The classes that read them have no
  field for the links, so nothing after them could carry any.
- **Stakeholders lose theirs as well.** The export writes the links for them and the import has no
  field. Analysis doesn't look at stakeholders, so few projects have such a link.
- **The terms come first,** in the import and in the domain loader, so a link can be made as soon as
  its item is in the project.
- **A restore can fail because of when a link is made.** It imports into a project that is already
  saved, so any query during the import saves what has been linked so far, and finding who approved an
  item is a query. If a term or a goal is linked to an item that isn't in the project yet, the whole
  restore is undone. `release/2.3` already has this: a restore over the project fails when an actor is
  approved and has a goal, or when an approved actor, solution element or relationship is linked to a
  term. Steps are the most exposed, because they belong to nothing until their scenario takes them.
- **Domain files are read by the same classes,** so their items get the links too.
- **A term can't be linked to a project.** `GlossaryTermImpl` lists `Project` among the types, but a
  project isn't a `ProjectOrDomainEntity`.

## Decisions

1. **Stakeholders are included.** It is the same change, and it leaves no type out.
2. **One helper, `GlossaryTermImports`,** beside `EntityKeyImports` and `ReviewImports`, sets both sides
   of the link. It replaces the copies in five assemblers.
3. **A link is made once its item is in the project,** or with no query before it is, as for an actor.
   For steps that is a separate pass after they are in their scenarios. This also fixes the failing
   restores above.
4. **A step that no scenario uses gets no link.** It isn't imported, and a link would stop the import.
5. **A stakeholder a restore keeps gets its links back** with its goals, because the restore deletes
   and recreates the terms.
6. **A link to a term that isn't in the file is skipped,** as it already is for a goal.

## Test plan

- **`ProjectXmlStreamingRoundTripIT`:**
  - The sample project links its term to an item of each type it has, and the full round trip compares
    what each term is linked to, from both sides.
  - A new test covers every type a term can be linked to. It reads the types from the mapping, so a
    new one fails the test until it is added. It also imports a file whose links go nowhere.
- **`RestoreBaselineOverProjectIT`:** the project's term is linked to an item of every type but a user
  stakeholder, and one of every type that can be approved is approved. Every restore in the class has
  to work with that. The links are there after a restore over the project and as a new one, and a
  second restore leaves no extra rows.
- **`DomainLoaderIT`:** a domain with a linked use case, scenario, step and stakeholder loads, and a newer
  version replaces it. It has a linked step that no scenario uses.
- `mvn clean verify`.

## Out of scope

- Projects imported before this. Analyzing one again adds its links.
- The list of links a restore couldn't put back (`droppedStakeholderLinks`) still names goals only.

## AC mapping

| Acceptance criterion | Covered by |
|---|---|
| Use case, scenario and step links survive an export and an import, both sides | `ProjectXmlStreamingRoundTripIT` |
| The same for a baseline restored over its project | `RestoreBaselineOverProjectIT` |
| A link to a term that isn't in the file is skipped | Decision 6; `ProjectXmlStreamingRoundTripIT` |
| Every type that can have a link is compared | Decision 1; `ProjectXmlStreamingRoundTripIT` |
| An existing export imports as before, with its links | The export is unchanged, so every round trip reads one |
