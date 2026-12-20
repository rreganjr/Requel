# #512 — ReqIF export as a built-in report generator

https://github.com/rreganjr/Requel/issues/512

Branch `512-reqif-export` from `release/2.2`, PR to `release/2.2`. The release plan sizes it at
3. #496 already built the parts it reuses (run parameters, the report-run read for MCP and the
CLI), so 3 holds.

## Summary

A fourth built-in generator, **ReqIF** (key `reqif`), renders a project as one ReqIF 1.2 file
(`.reqif`), the OMG format DOORS, Polarion and codebeamer import. Each goal, story, actor, use
case, scenario, step and glossary term becomes a `SPEC-OBJECT` whose `IDENTIFIER` is its #542
key. The model's links become `SPEC-RELATIONS`, and one `SPECIFICATION` holds the tree. Because
the identifiers stay the same between exports, re-importing an updated export updates the target
tool's objects instead of duplicating them.

Review against the tree:

- **#542 and #501 have landed.** Keys give the identifier scheme the issue left open. The export
  now carries `reviewStatus`, `approvedBy` and `approvedAt`, so the approval question can be
  settled.
- **#496 did the plumbing.** The generator runs from the UI, REST, the gateway, MCP
  (`runReport`) and the CLI (`requel report <project> reqif`) with no new endpoints.
- **The export has no last-modified time,** only `dateCreated`, so `LAST-CHANGE` needs a source
  (decision 3).
- **The ReqIF XSD can be validated offline.** `reqif.xsd` pulls in 23 more schemas (OMG's XHTML
  driver, W3C's `xml.xsd` and the XHTML modularization modules), 139 KB in all. A trial
  validation with local copies passed, using the JDK validator.

## Locked decisions

1. **IDENTIFIER = the entity key.** Each spec object's identifier is its key (`GO-4HX0TA`), the
   same key that the Gherkin tags and the ticket use. It doesn't change when the project is
   renamed or moved to another install. Other identifiers are built from keys, so they are
   stable too:
   - spec types, data types and attribute definitions get fixed names (`RQ-T-GOAL`,
     `RQ-DT-STRING`, `RQ-A-GOAL-NAME`);
   - a relation is `R-<from>-<kind>-<to>`, with kind `SUPPORTS`, `STORY-GOAL` and so on;
   - a hierarchy node is its path of keys (`H-UC-x-SC-y-SP-z`), so a step shared by two
     scenarios gets one node under each;
   - the specification is `RQ-SPEC`.

   A key is an NCName, as `xsd:ID` requires. An export from before 2.2 has no keys and stops the
   transform with a message ("export from 2.2 or later"); the run path calls `require`.
2. **ReqIF Implementation Guide attribute names.** Every type has `ReqIF.ForeignID` (the key),
   `ReqIF.Name` (string) and `ReqIF.Text` (XHTML), each with a readable `LONG-NAME`. Target tools
   map those three without a manual mapping step. The other attributes have plain names.
3. **LAST-CHANGE = the run time.** Requel passes a new reserved parameter, `generatedAt` (ISO-8601
   UTC, seconds). It goes in the header's `CREATION-TIME` and in every `LAST-CHANGE`, so a
   re-import always updates.
   - Like `projectVersion`, a caller can't set it. `ReportParameters` reserves it, and it is
     left out of a generator's listed parameters.
   - The output is byte-stable apart from that one timestamp. The tests pass a fixed value.
4. **Tags and approval are attributes.**
   - `Tags`: a string, the entity's tags space-separated as `category:value`, with the colour
     dropped. Absent when the entity has no tags.
   - `Status`: an enumeration with the values Draft, In review and Approved, from
     `reviewStatus`. A missing status reads as Draft.
   - `Approved by` (string) and `Approved at` (date). Present only on an approved entity.

   Steps have no review status (#501), so the step type has no status attributes.
5. **Text as XHTML.** `ReqIF.Text` is an `<xhtml:div>` holding one `<xhtml:p>` per non-blank line
   of the text. Building it found that indented output puts whitespace inside a paragraph that
   mixes text and `<xhtml:br/>`, so the plan's `br` became a paragraph per line. The serializer
   escapes `<`, `&` and `>`. An empty text leaves out the value. Names go in `ReqIF.Name` through
   `normalize-space`.
6. **Spec types:** goal, story, actor, use case, scenario, step and glossary term, one each.
   Scenario types (Primary, Alternative, …) go in a `Scenario type` enumeration on the
   scenario. A step's actor role reads as in the Gherkin and ticket exports (#468): `ReqIF.Name`
   is the name as it reads, with "the system" or the actor filled in.
7. **Relations,** one `SPEC-RELATION-TYPE` per kind:

   | Kind | From → to |
   | --- | --- |
   | one per goal relation type (`SUPPORTS`, `CONFLICTS`, `REFINES`, `DUPLICATES`, `DEPENDS-ON`, `OBSTRUCTS`, `MEASURES`) | goal → goal |
   | `ACTOR-GOAL` | actor → goal |
   | `STORY-GOAL`, `STORY-PRIMARY-ACTOR`, `STORY-ACTOR` | story → goal, actor |
   | `USECASE-GOAL`, `USECASE-ACTOR`, `USECASE-PRIMARY-ACTOR`, `USECASE-STORY` | use case → goal, actor, story |
   | `USECASE-SCENARIO` | use case → each scenario it uses (primary and additional) |
   | `SCENARIO-STEP` | scenario → each step, a sub-scenario included, in order |
   | `TERM-CANONICAL` | glossary term → its canonical term |

   The issue's list gains use case → story, actor → goal and the stories' and use cases'
   primary actor (a distinct role); the export has all of them. A relation type is only declared when the project has a relation of that kind, so a
   small project's file stays small.
8. **Specification tree.** One `SPECIFICATION` named after the project, with five chapter
   objects: Goals, Actors, Stories, Use Cases and Glossary.
   - Each chapter is a spec object of type `Chapter` (`ReqIF.ChapterName`), so a tool shows it
     as a heading.
   - Under Use Cases, each use case lists the scenarios it uses (primary first, then the others
     by id), and each scenario lists its steps in order, sub-scenarios nested.
   - Everything else is by creation order (the numeric id), as in the other generators.
   - A scenario in no use case goes in a sixth chapter, "Other scenarios", so nothing is lost.
9. **Header.** `TITLE` is the project name. `REQ-IF-TOOL-ID` and `SOURCE-TOOL-ID` are `Requel`,
   `REQ-IF-VERSION` is `1.0` (the schema's own value for ReqIF 1.x), and `COMMENT` holds
   `projectVersion`.
10. **Media type** `application/reqif+xml`, extension `.reqif`. The stylesheet declares that media
    type, and `GenerateReportCommandImpl`'s map gains it. (`application/xml` would map to `.xml`,
    and some importers pick the parser by extension.)
11. **One PR,** with the vendored schemas (decision 12) and their notice. It also folds in a
    small #496 fix found while reading the export schema. The project's description is
    `rp:description`, not `rp:text`, so the Gherkin Feature never showed it. The Gherkin
    stylesheet, its fixture and its doc are updated to match.
12. **Vendored test schemas.** The 24 schema files go under
    `modules/requel-app/src/test/resources/reqif-schema/`, laid out by host and path. A resource
    resolver maps each `schemaLocation` URL to its copy, so the test needs no network.
    - A `NOTICE.md` there names the sources: the OMG ReqIF 1.2 specification schema, and the W3C
      schemas under the W3C Software and Document License.
    - Test scope only: nothing ships in the jar.

## Steps

1. `GenerateReportCommandImpl`: `application/reqif+xml` → `.reqif`. Reserve `generatedAt`.
   - `ReportParameters.GENERATED_AT`: left out of `declared`, refused by `check`.
   - `ProjectQueryController.run` sets it beside `projectVersion` (the only place that sets
     `projectVersion`).
2. `xslt/project2reqif.xslt`, XSLT 1.0 under XSLTC with secure processing, like the others:
   - the header, datatypes and spec types (static);
   - spec objects per type;
   - relations, with relation types declared only when used;
   - the specification tree (recursive for sub-scenarios, with paths for identifiers);
   - helpers: `require`, `reads-as`, the text-to-XHTML template and the tags string.
3. `BuiltinReportGenerators.REQIF` ("reqif", "ReqIF", `xslt/project2reqif.xslt`) in `ALL`. The
   upgrader adds it to existing projects.
4. Test schemas and their notice (decision 12).
5. Docs:
   - `doc/guides/emit-reqif-format.md`: the mapping, identifiers, attributes and how to import;
   - a row in `emit-ticket-format.md`'s generator table;
   - the website reports guide and the integrations CLI example.

## Test plan

- **`Project2ReqifXsltTest`** over `emit/reqif-fixture.xml`. The fixture covers every entity
  type and relation kind, a shared step, a sub-scenario, an orphan scenario, tags, an approved
  entity and a text with `<`, `&` and a line break.
  - **Golden file** `reqif-fixture.golden.reqif`, with `generatedAt` fixed.
  - **XSD validation** of the golden output and of every test output, offline, against the
    vendored schemas.
  - **Identifiers:** two renders with different `generatedAt` values differ only in those
    timestamps (normalized, they are equal). Every `SPEC-OBJECT` `IDENTIFIER` equals its key.
  - **References:** every `*-REF` resolves to an identifier in the file. Every relation's source
    and target are spec objects.
  - **XHTML text:** the unsafe text comes back as the same characters (read through the DOM),
    with a `br` at the line break.
  - **Pre-2.2 export:** with no keys, the transform stops with the "export from 2.2 or later"
    message.
- **`ReportGenerationIT`:**
  - a new project lists ReqIF among the built-ins;
  - the run returns `application/reqif+xml` and `.reqif`, and the output validates against the
    XSD;
  - `generatedAt` can't be given (400) and isn't among the listed parameters;
  - the upgrader adds ReqIF.
- **e2e** (`reqif-export-512.e2e.ts`): Run on ReqIF downloads `ReqIF.reqif` with no parameter
  dialog. The file's root is `REQ-IF`.
- **Manual (Ron):** open an export of a sample project in ReqIF Studio (or another free viewer)
  and check the tree and relations show.

## Out of scope

- ReqIF import, `.reqifz` and attachments.
- Annotations and provenance.
- Vendor-specific mappings.
- A real last-modified time per entity (that would mean an export schema change).

## Risks

- **XSLTC and the XHTML namespace.** The output mixes the ReqIF default namespace with the
  `xhtml` prefix. `exclude-result-prefixes` and literal result elements have to put the
  declarations on the root once, or the golden diff is noisy. The trial validation above used
  exactly this shape.
- **Hierarchy identifiers from paths** can get long for deep sub-scenario nesting. They stay
  NCNames, and ReqIF sets no length limit.
- **Some importers reject an empty `SPEC-RELATIONS` or `SPECIFICATIONS`.** The file always has
  the specification, and leaves out an empty relations element.

## Acceptance criteria → where

| AC | Where |
| --- | --- |
| Output validates against the ReqIF 1.2 XSD | `Project2ReqifXsltTest`, `ReportGenerationIT` (vendored schemas) |
| Golden file covers every entity type and relation kind | `Project2ReqifXsltTest` and its fixture |
| Two exports identical apart from creation time; same IDENTIFIERs | `Project2ReqifXsltTest` (decision 3: `generatedAt` is the only difference) |
| XHTML-unsafe text comes through as valid XHTML | `Project2ReqifXsltTest` |
| Listed with the built-ins; runs from UI, REST, gateway/MCP, CLI | `ReportGenerationIT`, e2e, #496's `runReport` read |
| Opens in a free ReqIF viewer | manual, Ron |
