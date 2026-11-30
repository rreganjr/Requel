# Fixture Room

Project version: abc123def456
Sources: Production Guide v1.1, PROJ-1235

## Goals

- `GO-000009` **Operators are replaceable** — More than one person can fill the Operator role.
- `GO-000010` **Viewers stay invisible** — Viewers are never shown to the panel.

## Actors

- `AC-000003` **Operator** — Runs a live room.
- `AC-000004` **Viewer** — Watches the relay.

## Use Cases

### `UC-000005` End a room

An operator ends a room.

Primary actor: Operator
Actors: Viewer
Goals: Operators are replaceable, Viewers stay invisible

**Primary scenario: `SC-000006` End a room**

1. `SP-000001` Open the admin console
2. `SP-000002` Press End

**Scenario: `SC-000008` End from the room list**

1. `SP-000002` Press End
2. `SC-000007` Confirm the end
   1. `SP-000003` Confirm in the dialog

## Other Scenarios

**Scenario: `SC-000013` Rehearse in test**

1. `SP-000001` Open the admin console

**Scenario: `SC-000014` Archive a room**

_No steps recorded._

## Glossary

- `GT-000011` **webinar** — A Zoom webinar.
- `GT-000012` **livestream** — The viewer relay. (see **webinar**)

## Open Issues

- **HIGH** Who holds the second seat? — on Goal `GO-000009` "Operators are replaceable"
- **HIGH** Shared high, stale only on the goal. — on Actor `AC-000003` "Operator", Goal `GO-000010` "Viewers stay invisible" (stale: the entity changed since this was raised)
- **HIGH** Stale high on the replaceable goal. — on Goal `GO-000009` "Operators are replaceable" (stale: the entity changed since this was raised)
- **LOW** Low, fresh. — on Goal `GO-000010` "Viewers stay invisible"

## Resources

- **Production Guide v1.1** (guide) — doc guide, docs/guide.pdf
  - Note: Authoritative for behaviour.
  - Cited by: End a room
- **PROJ-1235** (ticket) — jira PROJ-1235, https://example.com/browse/PROJ-1235
  - Defers to: Production Guide v1.1 (the guide wins on behaviour)
  - Derived: Operators are replaceable (AC1), Viewers stay invisible (AC2)

## Traceability

Requel project "Fixture Room": 2 goals, 2 actors, 1 use cases, 5 scenarios, 3 steps, 1 stories, 2 glossary terms, 4 open issues (2 stale), 1 advisory issues.
Sources: Production Guide v1.1, PROJ-1235.
