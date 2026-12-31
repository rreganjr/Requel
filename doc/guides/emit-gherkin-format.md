# Emitted Gherkin format

How Requel renders a project as a Gherkin feature file, for BDD tools such as Cucumber, behave and
Reqnroll. Introduced by [#496](https://github.com/rreganjr/Requel/issues/496). The bundled
**Gherkin Features** generator (`xslt/project2gherkin.xslt`, built-in key `gherkin`) produces it;
how generators work in general is in [emit-ticket-format.md](emit-ticket-format.md).

## Summary

- One `Feature` for the project, one `Rule` per use case, one `Scenario` per scenario a use case
  uses.
- Step keywords come from the scenario type and the step's actor role.
- Each scenario is tagged with its use case's key and its own (#542), then with the tags.
- An unchanged project renders byte-identically, so a diff shows what changed.
- Media type `text/x-gherkin`, extension `.feature`. Every file the tests render is read back with
  the official Cucumber parser (`io.cucumber:gherkin`).

## Shape

```gherkin
# Requel project version: 3f1c9a0d2b7e
Feature: Live rooms
  The project's description.

  Rule: End a room
    An operator ends a room.

    @UC-4HX0TA @SC-7Q2K9M @release:2.2 @smoke-test
    Scenario: End a room
      Given a room is live
      When Operator presses End
      Then the system ends the room
      And the viewers are told the room ended
```

| Gherkin | Source in the model |
| --- | --- |
| `# Requel project version` | the `projectVersion` parameter, as in the ticket |
| `@tag` above `Feature` | the `tag` parameter, when given, in lower case |
| `Feature:` and its description | project name and description |
| `Rule:` and its description | each use case, in creation order; name and text |
| `Scenario:` and its description | the use case's primary scenario, then its other scenarios in creation order; name and text |
| tags above `Scenario` | the use case's key, the scenario's key, the use case's tags, then the scenario's tags the use case doesn't have |
| steps | the scenario's steps, flattened (below) |

There is no `Background`, and no tags on a `Rule`: Cucumber's support for both differs between
implementations. Scenarios no use case uses are left out, as are goals, stories, the glossary and
annotations.

## Steps

A scenario used as a step is replaced by its own steps, recursively. Each leaf step gets a keyword:

1. `Given` when the step, or a scenario it sits in, is a precondition.
2. `When` when its actor role is the primary actor or a named actor.
3. `Then` when its actor role is the system.
4. Otherwise the keyword before it, or `When` when it is first.

A step whose keyword is the same as the one before it is written `And`.

Step text is the step as it reads in that use case ([#468](https://github.com/rreganjr/Requel/issues/468)):
the primary actor's name, `the primary actor` when the use case has none, `the system`, or the
named actor, then the step name. A step shared by two use cases reads right in each.

## Tags

A tag assignment's token is `category:value[color]` or `value[color]`. The colour is dropped and
spaces become `-`, so `smoke test[green]` is `@smoke-test`. Tags are sorted by token.

The `tag` parameter keeps only the use cases with that tag. It matches in any case, with spaces
read as `-`, with or without the category: `release:2.2` and `2.2` both match
`release:2.2[blue]`. With no match the file is a `Feature` with no rules.

## Escaping

Names and texts go through `normalize-space`, so each is one line. A description that would read
as Gherkin (starting with `Feature:`, `Rule:`, `Background:`, `Scenario:`, `Scenario Outline:`,
`Scenario Template:`, `Scenarios:`, `Example:`, `Examples:`, `Business Need:`, `Ability:`, `@`,
`#`, `|`, `"""` or a code fence) gets a `\` in front, so it stays a description.

## Running it

- **UI:** the project's Reports page; **Configure run** on Gherkin Features asks for the tag.
- **REST:** `GET /api/projects/{name}/reports/{id}/run?tag=smoke`, with the report's id or key
  (`RP-...`).
- **Gateway, MCP and CLI:** the `runReport` read, by id, key (`RP-...`), built-in key or name:
  `GET /api/gateway/query/projects/{name}/reports/gherkin/run?tag=smoke`, the MCP `runReport`
  tool, or `requel report <project> gherkin --tag smoke -o project.feature`. The read returns the
  document; it changes nothing. (The `GenerateReport` command stays off the gateway: it
  produces a file stream, not a JSON result.)
