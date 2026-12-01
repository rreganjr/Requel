# #496 — Gherkin (.feature) export as a built-in report generator

https://github.com/rreganjr/Requel/issues/496

Branch `496-gherkin-export` from `release/2.2`, PR to `release/2.2`. The release plan sizes it at
2, plus 1 for the tag-scoped run. With the report-run read added in review, it is closer to 5.

## Summary

A third built-in generator, **Gherkin Features** (key `gherkin`), renders a project as one Gherkin
6 `.feature` file. The project is the Feature, each use case is a Rule, and each scenario a use
case uses is a Scenario. Steps are Given, When or Then from their scenario type and actor role
(#468), with And for a repeated keyword.

Each Scenario is tagged with its use case's and its own keys (#542), followed by their own tags. An
optional `tag` parameter limits the file to the use cases with that tag.

A new read runs any generator and returns its output, so the file can be fetched from the
UI, MCP (`runReport`) and the CLI (`requel report`), not just downloaded in the app.

Review against the tree: #468 and #542 have both landed, so nothing blocks it. Two points from
the tree changed the scope:

- **No report runs from MCP or the CLI today.** `GenerateReport` is denied on the gateway as a
  file transfer, so the issue's "runs from the UI, MCP and CLI" needs a new read (decision 7).
- **Report parameters.** The only parameter today is `projectVersion`, which the server sets.
  The scoped run needs a parameter the caller sets (decision 6).

## Locked decisions

1. **Shape, as the issue has it.** One Feature per file (a Gherkin parser rule).
   - Feature: the project. Its text is the description.
   - Rule: a use case, in creation order. Its text is the Rule description.
   - Scenario: each scenario the use case uses, primary first, then the others in creation
     order.
   - No Background, and no tags on the Rule. The Cucumber grammar supports neither reliably.
   - Scenarios in no use case are left out.
2. **Steps.**
   - A step of a PreCondition scenario is Given.
   - A step whose role is the primary actor or a named actor is When; a system step is Then.
   - A step with no role takes the keyword before it, and is When if it comes first.
   - A step with the same keyword as the step before it is And.
   - A sub-scenario used as a step is flattened into its steps, in order, so its keywords come
     from its own steps.
   - Step text is the name as rendered for that use case (#468's `reads-as`), so a shared step
     reads correctly in each use case.
3. **Tags on each Scenario:**
   - first the use case's key, then the scenario's key (`@UC-4HX0TA @SC-7Q2K9M`, decided in
     review);
   - then the use case's tags, then the scenario's own;
   - a tag token's spaces become `-`, and a repeated tag appears once.
4. **Byte-stable,** like the ticket emit (#275):
   - lists sorted by the numeric part of the id;
   - no dates;
   - `normalize-space` on names and texts;
   - IDREFs resolved through `require`, so a dangling reference fails the run.
5. **Texts that would parse as Gherkin.** A description line or name that starts with a Gherkin
   keyword (`Feature:`, `Rule:`, `Background:`, `Scenario:`, `Scenario Outline:`, `Example:`,
   `Examples:`), or with `@`, `#`, `|` or `"""`, gets a `\` in front of it.
   - Gherkin has no escape for description lines, but a line that no longer starts with a
     keyword is read as plain description, and the backslash shows a reader why it's there.
   - Step text is one line already; names go through `normalize-space`.
   - The Cucumber parser test covers this with a fixture whose texts start with keywords.
6. **Caller-set parameters.**
   - `GET /api/projects/{name}/reports/{id}/run` passes every query parameter to the
     generator as an XSLT parameter, except `projectVersion`, which the server still sets.
   - Names must be XML names, at most 16 parameters, each value up to 200 characters.
   - `ReportGeneratorDto` gains `parameters`: the names of the generator's top-level
     `xsl:param`s other than `projectVersion`, read from its text. The run dialog shows a
     field for each, so a user's own generator can take parameters too.
7. **Report-run read** (decided in review):
   - `QueryGateway.runReport(projectName, generator, params)` returns a `ReportOutputDto`
     (generator name, media type, file extension, content as text).
   - `generator` is an id, a built-in key (`gherkin`) or a generator name.
   - The gateway route is `GET /api/gateway/projects/{name}/reports/{generator}/run`, plus
     `RestQueryGateway`, the MCP tool `runReport` and `requel report <project> <generator>
     [--param name=value ...]` (with `--tag` as a shortcut), which writes the output to stdout
     or `-o file`.
   - It is a read: it changes nothing, so it needs no allowlist entry, and `GenerateReport`
     stays denied as a command.
8. **The scoped run** (decided in review). With `tag` set:
   - only use cases with that tag (matched like search: case-insensitive, spaces read as `-`)
     and the scenarios they use appear;
   - the Feature line carries `@<tag>`;
   - with no matching use case the file is a Feature with no Rules, which still parses;
   - an empty `tag` means the whole project.
9. **Existing projects** get the generator from `BuiltinReportGeneratorUpgrader` (#275), as the
   ticket generator did.
10. **One ticket, one PR.**

## Steps

1. **`project2gherkin.xslt`** in `requel-app/src/main/resources/xslt`: XSLT 1.0, text output,
   media type `text/x-gherkin` and the `.feature` extension, the way the ticket generator's
   `xsl:output` gives them.
   - It reuses the ticket emit's `require`, `reads-as` and sort conventions, copied: XSLT
     1.0 has no shared include that works for a stored generator text.
   - `tag` and `projectVersion` parameters; `projectVersion` goes in a `# version` comment line,
     as the ticket's version line does.
2. **`BuiltinReportGenerators.GHERKIN`** (`gherkin`, "Gherkin Features"), added to `ALL`.
3. **Parameters:**
   - `ProjectQueryController.runReport` passes the query parameters through (decision 6);
   - a `ReportParameters` helper lists a generator's `xsl:param` names, with
     `ReportGeneratorDto.parameters`.
4. **The read:**
   - `ReportOutputDto`, `QueryGateway.runReport`, `InProcessQueryGateway`, the
     `GatewayQueryController` route and `RestQueryGateway`;
   - the MCP `runReport` tool with its schema and `QueryDescriptions`;
   - the CLI `ReportCommand`.
   - The generator is resolved by id, then built-in key, then name, and a 404 names the
     generator if none matches.
5. **Angular:**
   - the report list's Run action opens a small dialog when the generator has parameters, with
     a field for each (none for the HTML and ticket generators, `tag` for Gherkin);
   - it downloads the result as now;
   - the `.feature` extension comes from the response.
6. **Docs:**
   - the reports guide section on Gherkin (mapping, tags, the `tag` parameter);
   - the integrations guide's MCP and CLI lines;
   - `doc/guides/emit-ticket-format.md` gets a pointer;
   - a short `doc/guides/emit-gherkin-format.md` as the format's contract, like the ticket's.

## Test plan

- **`Project2GherkinXsltTest`** (unit, with a fixture, like `Project2TicketXsltTest`):
  - a golden file;
  - two use cases sharing one step, each rendering it for its own primary actor;
  - PreCondition → Given, actor → When, system → Then, repeats → And;
  - a flattened sub-scenario;
  - key and use case tags on the Scenario line and none on the Rule;
  - a scenario in no use case left out;
  - two runs give the same bytes;
  - the scoped run, matching and not matching;
  - texts starting with Gherkin keywords escaped.
- **Parser check:** every output in that test, including the keyword fixture, parses with the
  official `io.cucumber:gherkin` parser (test scope) with no errors. This also checks the Rule,
  Scenario and step counts.
- **`ReportGenerationIT`:**
  - the Gherkin generator is on a new project and is added by the upgrader to an existing one;
  - it runs over REST with and without `tag`;
  - `projectVersion` can't be overridden;
  - a parameter with a bad name or a long value gets a 400;
  - `parameters` lists `tag`.
- **Gateway:** `runReport` by id, key and name, and 404 for an unknown generator. MCP:
  `McpReadServiceTest` and the tool catalog lockstep IT. CLI: `QueryCommandsTest` for
  `requel report` with `--tag` and `-o`.
- **Angular specs:** the run dialog appears only for a generator with parameters and passes
  them.
- **e2e:** run Gherkin Features with a tag from the report list and check the downloaded
  `.feature` starts with `@<tag>` and `Feature:`.

## Out of scope

- One `.feature` file per use case (zip output).
- Scenario Outline and Examples tables.
- Step definitions or any test code.
- Running a generator from the gateway as a command (`GenerateReport` stays denied).

## Risks

- **The Gherkin parser is a test-scope dependency** (`io.cucumber:gherkin`). Check its licence
  (MIT) and that it has no transitive conflicts with the app's Jackson.
- **Passing query parameters to user-written XSLT.** Values are strings, bounded in length and
  number, and only set declared `xsl:param`s (an undeclared one is ignored by XSLT). They can't
  reach the file system: the transformer already runs with secure processing (#275).

## Acceptance criteria → where

| Criterion | Where |
|---|---|
| Two use cases sharing a step render one Feature, two Rules, and the step reads right in each | `Project2GherkinXsltTest` |
| The output parses with the Cucumber Gherkin parser, including keyword-led texts | `Project2GherkinXsltTest` (parser check) |
| PreCondition → Given, actor → When, system → Then, repeats → And | `Project2GherkinXsltTest` |
| Use case and scenario tags on the Scenario line, none on the Rule | `Project2GherkinXsltTest` |
| A scenario in no use case doesn't appear | `Project2GherkinXsltTest` |
| The same project renders identical bytes twice | `Project2GherkinXsltTest`, `ReportGenerationIT` |
| Listed on an existing project after upgrade; runs from the UI, MCP and CLI | `ReportGenerationIT`, MCP and CLI tests, the e2e |
| (Comment) a tag-scoped run | `Project2GherkinXsltTest`, `ReportGenerationIT`, the e2e |
| (Comment) requirement keys as tags | `Project2GherkinXsltTest` |
