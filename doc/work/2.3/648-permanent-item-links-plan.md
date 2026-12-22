# #648 Permanent item links by key — plan

https://github.com/rreganjr/Requel/issues/648

Target release **2.3**. Base the implementation on `release/2.3`. Lands after #643 and before the item-page redesigns (#625 to #633), so they build their tab and return links on key-based URLs once.

## Summary

Item pages open by database id (`/projects/:name/goals/:goalId`). Ids change whenever an item is recreated: on import into another instance and on #610's restore over a project. Keys (#542) do not. Make the key the address of an item: routes and the app's item reads accept a key or an id, the app's own links use the key, and stakeholders and reports, which have no key today, get one.

## Locked decisions

### At review (Ron), December 21, 2026

1. **The same routes accept a key or an id.** `/projects/:name/goals/GO-7Q2K9M` and `/projects/:name/goals/123` both open the goal. There is no separate short route.
2. **The app's own links use the key** whenever the item has one: lists, search results, breadcrumbs, and links between items.
3. **Opening an item by id rewrites the address to the key** without adding a history entry, so a link copied from the address bar is permanent.
4. **A key of the wrong type redirects to the right page.** A story key under `/goals/` opens the story. This bypasses nothing: reads are authorized per project, the key lookup makes the same check, and the destination page loads through its own read.
5. **Item reads accept an id or a key on the server,** as the gateway, the MCP tools, and the solution-element read already do. The app does not resolve keys in a separate request.
6. **Stakeholders and reports get keys in this ticket,** following the #542 pattern: a key column, a backfill for existing rows, and an attribute in the project XML.
7. **8 points.**

### My calls

- **Prefixes:** `SH` for a stakeholder and `RP` for a report. Neither clashes with `GO`, `ST`, `AC`, `UC`, `SC`, `SP`, `GT`, `SE`, or `RL`.
- **Baselines keep id links.** A restore keeps the same baseline rows, so their ids are stable within an instance. Moving baseline history between instances is its own ticket.
- **Domains need nothing.** `/domains/:key` already uses the domain's key.
- **An id in the URL still works** and is never refused, so existing bookmarks and the e2e helpers that open items by id keep working.
- **Import keeps a key from the file** and generates one when the file has none, as #542 does for the existing types.

## Contracts

- `EntityKeys`: the `SH` and `RP` prefixes and their type names.
- A Flyway migration, the next integer after `V59` when the PR is ready: a nullable unique `entity_key` column on the stakeholder and report tables, matching the #542 columns. `EntityKeyBackfillInitializer` fills existing rows.
- `project.xsd`: an optional key attribute on `stakeholder` and `report`, read and written by the JAXB mappers. A file without it imports and gets new keys.
- `ProjectQueryController`: each item read takes `{idOrKey}` where it takes an id, resolved the way `InProcessQueryGateway.entityId` resolves it. A key of another type answers 404 with a message that names the item's actual type.
- `GET /api/projects/{name}/entities/by-key/{key}` covers stakeholders and reports.
- Item DTOs for stakeholders and reports gain `key` (additive).
- Angular: `shared/entity-routes.ts` builds links from the key when present. Route parameters keep their names and carry either form.

## Step-by-step

1. Keys for stakeholders and reports: prefixes, columns, migration, backfill, DTOs, XML.
2. Item reads accept an id or a key, with the wrong-type message.
3. `entity-routes.ts` and the pages: build links from keys, rewrite an id address to the key with `replaceUrl`, and on a wrong-type 404 look the key up and redirect.
4. Show the key on stakeholder and report pages where the other item pages show theirs.
5. Update `doc/guides` where a URL with an id is given as an example.

## Test plan

- `EntityKeysTest` for the new prefixes. A migration test on Testcontainers MySQL that existing stakeholders and reports get distinct keys.
- `ProjectXmlStreamingRoundTripIT`: stakeholder and report keys survive export and import; a file without them imports and gets keys.
- API tests for each item read by id, by key in upper and lower case, by a key of another type (404 naming the type), by an unknown key (404), and without project access (403).
- `entity-routes.spec.ts` for key and id links. Page specs for the address rewrite and the wrong-type redirect.
- e2e: extend `entity-keys-542.e2e.ts` to open a goal, a stakeholder, and a report by key, and to follow a list link and check the address holds the key. Export and import a project and open the same key link.
- After #610 lands: restore a baseline over a project and open a key link taken before the restore.

## Out of scope

- Baseline history portability.
- Keys for tags, annotations, positions, or import sessions.
- Removing id support from routes or reads.

## Risks

- **A key that looks like an id.** Keys have a two-letter prefix and a hyphen, so a value of digits only is an id. Keep that rule in one place on the server and one in the client.
- **Every item page changes its loader.** The change is mechanical, but it touches each editor that the redesigns then rework. Landing this first avoids doing it twice.
- **Migration numbering.** #611, #613, #646, and #647 also take migrations. Take the number when the PR is ready to merge.
- **Report templates** that print an item URL by id, if any exist, would keep working but would not be permanent. Check the bundled templates.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| An item route accepts the key where it accepts an id, for every item type with a key | API tests and the e2e by-key opens |
| Stakeholders and reports have keys | Migration test, round-trip IT, e2e |
| Links the app builds use the key | `entity-routes.spec.ts` and the e2e address check |
| Existing links by id keep working | API tests by id and the unchanged e2e helpers |
| A key link survives export and import, and a restore over the project | Round-trip e2e, and the #610 restore check |
| A key that matches nothing shows the not-found page | Page spec and API 404 test |
