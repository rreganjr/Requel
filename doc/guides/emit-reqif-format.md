# Emitted ReqIF format

How Requel renders a project as ReqIF 1.2, the OMG format that requirements tools such as DOORS,
Polarion and codebeamer import. Introduced by
[#512](https://github.com/rreganjr/Requel/issues/512). The bundled **ReqIF** generator produces it
(`xslt/project2reqif.xslt`, built-in key `reqif`). How generators work in general is in
[emit-ticket-format.md](emit-ticket-format.md).

## Summary

- One `.reqif` file per project, valid against the ReqIF 1.2 schema (the tests validate every
  output).
- Each goal, story, actor, use case, scenario, step and glossary term is a `SPEC-OBJECT`, and its
  `IDENTIFIER` is the requirement's key (#542). Re-importing a later export updates the objects
  in the target tool instead of adding copies.
- The links between requirements are `SPEC-RELATIONS`, and one `SPECIFICATION` holds the tree.
- Media type `application/reqif+xml`, extension `.reqif`. No `.reqifz`: there are no
  attachments.
- Needs an export from Requel 2.2 or later. An older export has no keys, and the run stops with
  a message saying so.

## Identifiers

| Element | `IDENTIFIER` |
| --- | --- |
| a requirement's spec object | its key, such as `GO-4HX0TA` |
| a chapter (Goals, Actors, ...) | `RQ-CH-GOALS`, `RQ-CH-ACTORS`, ... |
| a type, data type, attribute or enum value | fixed, such as `RQ-T-GOAL`, `RQ-A-GOAL-NAME`, `RQ-EV-STATUS-APPROVED` |
| a relation | `R-<from key>-<kind>-<to key>`; a scenario's steps add their position: `R-SC-…-SCENARIO-STEP2-SP-…` |
| a tree node | `H-` and the path of keys to it, a step's position after it: `H-UC-…-SC-…-SP-….3` |

Every identifier is built from keys or fixed names, so an unchanged project gives the same
identifiers in every export.

## Attributes

Every spec object type has the three attributes the ReqIF Implementation Guide names, which
target tools map without a manual step:

| Attribute (`LONG-NAME`) | Type | Value |
| --- | --- | --- |
| `ReqIF.ForeignID` | string | the key |
| `ReqIF.Name` | string | the name; a step or scenario reads with its actor role filled in ("the system ends the room", "Viewer confirms ...", "the primary actor opens ...") |
| `ReqIF.Text` | XHTML | the text, one `xhtml:p` per non-blank line; left out when there is no text |

Every type except the step also has:

| Attribute | Type | Value |
| --- | --- | --- |
| `Tags` | string | the tags, `category:value` with the colour dropped and spaces as `-`, sorted and space-separated; left out when there are none |
| `Status` | enumeration | Draft, In review or Approved (#501); no status reads as Draft |
| `Approved by` | string | the approver's username, when approved |
| `Approved at` | date | when it was approved |

A scenario also has `Scenario type`, an enumeration of Precondition, Primary, Optional,
Alternative and Exception. Chapters are objects of type `Chapter` with `ReqIF.ChapterName`.
Each enumeration value's name is in both its `LONG-NAME` and its `OTHER-CONTENT`, because some
readers (ReqIFSharp and its web viewer) show a value by `OTHER-CONTENT`.

## Relations

There is one `SPEC-RELATION-TYPE` per kind, declared only when the project has a relation of
that kind:

| Kind | From → to |
| --- | --- |
| `SUPPORTS`, `CONFLICTS`, `REFINES`, `DUPLICATES`, `DEPENDS-ON`, `OBSTRUCTS`, `MEASURES` | goal → goal (the goal relation's type) |
| `ACTOR-GOAL` | actor → goal |
| `STORY-GOAL`, `STORY-PRIMARY-ACTOR`, `STORY-ACTOR` | story → goal, actor |
| `USECASE-GOAL`, `USECASE-PRIMARY-ACTOR`, `USECASE-ACTOR`, `USECASE-STORY` | use case → goal, actor, story |
| `USECASE-SCENARIO` | use case → each scenario it uses |
| `SCENARIO-STEP` | scenario → each step, a sub-scenario included, in order |
| `TERM-CANONICAL` | glossary term → its canonical term |

## Tree

One `SPECIFICATION`, named after the project, with these chapters:

1. **Goals**, **Actors** and **Stories**, each a flat list in creation order.
2. **Use Cases**. Each use case holds the scenarios it uses, the primary one first. Each scenario
   holds its steps in order, with sub-scenarios nested.
3. **Other scenarios**, only when a scenario is in no use case.
4. **Glossary**.

A step used in two places gets a node in each, pointing to the same spec object.

## Header and timestamps

- `TITLE` is the project name, and `COMMENT` gives the project version.
- `REQ-IF-TOOL-ID` and `SOURCE-TOOL-ID` are `Requel`.
- `CREATION-TIME` and every `LAST-CHANGE` are the run time. Requel sets it as the `generatedAt`
  parameter, and a caller can't. Every re-import therefore counts as newer and updates the
  objects.
- Apart from that one timestamp, an unchanged project gives the same bytes every time.

## Running it

- **UI:** the project's Reports page, **Run & download** on ReqIF.
- **REST:** `GET /api/projects/{name}/reports/{id}/run`, with the report's id or key (`RP-...`).
- **Gateway, MCP and CLI:** the `runReport` read (#496). That is
  `GET /api/gateway/query/projects/{name}/reports/reqif/run`, the MCP `runReport` tool, or
  `requel report <project> reqif -o project.reqif`.

To check a file by hand, open it in a free ReqIF viewer such as ReqIF Studio. The tree and the
relations should show.
