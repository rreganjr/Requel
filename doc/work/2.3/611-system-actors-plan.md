# #611 Actors that are systems — plan

https://github.com/rreganjr/Requel/issues/611

Target release **2.3**. Base the implementation on `release/2.3`. Follow-on to #582 and #585. Lands before #621, #630 and #637.

## Summary

Give an actor a kind, **Person** (the default) or **System**. `C4Workspace` adds every actor with `model.addPerson`, so Payment Provider and Identity Provider draw as people. A System actor becomes a C4 software system tagged `External`, the tag `C4Workspace` already gives external solution elements, in both views, both exports and `design.md`.

## Locked decisions

### At review (Ron), December 21, 2026

These answer the issue's "Decisions for the review".

1. **A System actor can be a step's named actor and a use case's primary or additional actor.** Requirements text does not change; only the C4 rendering does.
2. **"Propose a model" (#587) does not set the kind in this ticket.** It may mention in its evidence that an actor looks like a system. Suggesting a change to an existing actor is a different kind of proposal and can follow.
3. **The field is `kind`**, with values `PERSON` and `SYSTEM`, shown as **Person** and **System**. It parallels `SolutionElementKind`, and "kind" is what #630 and #637 already call it.

### My calls

Ron confirmed the name-clash rule and the version 3 to 4 update on December 21, 2026.

- **Migration:** the next integer after `V59` when the PR is ready, `ALTER TABLE actors ADD COLUMN kind varchar(16) NOT NULL DEFAULT 'PERSON'`. Existing actors become Person.
- **XML:** an optional `kind` attribute on `actor` in `project.xsd` and `domain.xsd`. Absent means Person, so older files import unchanged.
- **Name clash:** people and software systems share one Structurizr namespace. Keep the existing rule: an actor whose name matches a solution element is added as `Name (actor)`, whichever kind it is.
- **Relationships:** a relationship to a System actor is `uses`, which `C4Workspace` already calls for a `SoftwareSystem` destination. Only a Person destination is `delivers`.
- **Web Application domain version 4** marks Payment Provider and Identity Provider as System. A project on version 3 gets the kind through the normal domain update, which fills gaps on matched actors without overwriting a kind the user set.

## Contracts

- `ActorKind` enum in `project-domain`; `Actor.getKind()`; column on `ActorImpl`.
- `EditActorInput.kind` (optional, omitted keeps the current value); `ActorDto.kind` and `ActorContentDto.kind` (additive). The lean project model read (#580) and the MCP and CLI actor reads carry it.
- `ActorImportXml` and the exporter read and write the attribute.
- Domain format: `kind` on a domain actor, checked by `DomainFileChecker`; `doc/guides/DOMAINS.md` documents it.
- `C4Workspace`: a System actor is `model.addSoftwareSystem(name, text)` with the `External` tag and is remembered against the actor, so the mapping from diagram element to project object (#621 relies on it) still resolves to the actor.

## Step-by-step

1. Domain, JPA, migration, DTOs and the edit command.
2. XML import and export, `project.xsd`, `domain.xsd` and `DomainFileChecker`, with the round-trip test.
3. `C4Workspace` and the three outputs: the views, Structurizr DSL and C4-PlantUML exports, and `design.md`. The AGENTS report lists the kind.
4. `web-application.xml` version 4 and the `doc/work` note the file's header asks for.
5. Angular: a Person / System choice in `actor-editor.ts` and a kind column in `actor-list.ts`. #630 carries both into its redesign.
6. Guides: `DOMAINS.md`, `emit-agents-format.md`, `emit-design-format.md`.

## Test plan

- `ProjectXmlStreamingRoundTripIT`: a System actor survives export and import; a file without the attribute imports as Person.
- C4 tests beside `UmlDiagramServiceTest`: a System actor is a software system tagged `External` in the context and container views; the DSL declares `softwareSystem … { tags "External" }` and passes Structurizr's parser; a Person actor's output is byte-identical to today's.
- A System actor and a solution element with the same name; a relationship in each direction.
- `WebApplicationDomainIT`: a new project shows Payment Provider as an external system; a version 3 project updated to 4 gains the kind and keeps a kind the user changed.
- `DomainFileCheckerTest`: accepts the two values, refuses another.
- A migration test on Testcontainers MySQL that existing rows read as Person.
- `actor-editor.spec.ts`, `actor-list.spec.ts`; extend `actors.e2e.ts` and `c4-585.e2e.ts`.

## Out of scope

- Suggesting the kind from AI (decision 2).
- The Actors redesign (#630) and the Model page (#621).
- Merging a System actor with an existing external solution element that duplicates it. The issue notes the duplication; a merge tool is separate work.

## Risks

- **Three formats change at once:** `project.xsd`, the domain format and the AGENTS report. Each has outside readers (the CLI's `requel domain validate`, MCP clients). All changes are additive and optional.
- **Migration numbering.** #613 and #637 also take migrations on parallel branches. Take the number when the PR is ready to merge.
- **Existing diagrams change** for any project that marks an actor as System, which is the point, but guide screenshots of the Web Application domain's C4 views change with version 4.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| A System actor draws as an external software system in both views; the DSL declares it with `tags "External"` and still validates | C4 tests and the DSL parser test |
| A Person actor is unchanged | Byte-identical output test |
| The kind round-trips; an older file imports as Person | `ProjectXmlStreamingRoundTripIT` |
| A new Web Application project shows Payment Provider as an external system | `WebApplicationDomainIT` |
