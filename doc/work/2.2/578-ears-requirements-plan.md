# #578 Modeling: requirements spec (EARS) report generator — plan

https://github.com/rreganjr/Requel/issues/578

## Summary

A built-in report generator, **Requirements (EARS)**, writes a `requirements.md` in the shape
spec-driven tools (Kiro, GitHub Spec Kit) read:

- each story with its acceptance criteria in EARS phrasing;
- the use cases no story covers, as requirements of their own;
- a Constraints section;
- every item citing its key (#542).

A story gets its acceptance criteria from a new direct link: **the scenarios that realize it**.
The story editor gets an Acceptance Criteria section and a **Create a scenario for this story**
action.

Size 5, re-estimated from 3 at review because of the direct link (Ron).

## Locked decisions

### At review (Ron)

- **A direct story → scenario link**, not "the scenarios of the use cases that reference the
  story". A story's acceptance criteria are exactly its linked scenarios.
- **#581 first**, so the Web Application domain's Check out has step roles.

### The link (my calls)

- **Shape:** many-to-many, ordered per story. A story lists its scenarios in the order they were
  added, and a scenario can realize several stories.
  - Table `story_scenarios` (`story_id`, `scenario_id`, `scenario_index`), migration `V57`.
  - `Story.getScenarios()` is a list; `Scenario.getRealizedStories()` is the inverse.
  - Deleting a story or a scenario removes its rows. The delete cascades are checked on MySQL
    too (`DeleteProjectMySqlIT` pattern).
- **Commands:** `AddScenarioToStory` and `RemoveScenarioFromStory`, mirroring
  `AddStoryToStoryContainer`.
  - Input: `projectName`, `storyId`, `scenarioId`; `Story[Edit]` is required.
  - Added to the gateway allowlist, so MCP and the CLI's typed commands get them.
- **Export and import:** `<story>` gains `<scenarios><scenarioRef>…</scenarioRef></scenarios>`
  in `project.xsd` and the published 2.1 copy. Import resolves the refs after the scenarios are
  in (assembler pattern), and a round-trip IT covers it.

### The app (my calls)

- **Story editor:**
  - An **Acceptance Criteria** section listing the linked scenarios, with Add (the scenario
    selector) and Remove.
  - **Create a scenario for this story** opens the new-scenario editor with `?story=<id>` and
    the story's name prefilled. Creating the scenario links it to the story, then the editor
    opens it (the AC).
- **Scenario editor:** Referenced By also lists the stories it realizes.
  - Folded-in fix: it also lists the use case it is the primary scenario of. Today it shows only
    use cases that hold it as an additional scenario (noticed on #581).

### The generator (my calls)

- **Engine:** an XSLT beside `project2gherkin.xslt`, `xslt/project2requirements-md.xslt`.
  - Key `requirements-ears`, name "Requirements (EARS)", media type `text/markdown`, file name
    `requirements.md`.
  - Added to `BuiltinReportGenerators.ALL`, so new and existing projects get it the way they got
    Gherkin (#496).
- **Byte-stable** like #275 and #496: lists in creation order (the numeric id), no dates, text
  through `normalize-space`, and every IDREF resolved through `require`.
- **Document:**
  ```
  # Requirements: <project>
  <project text>

  ## Requirements
  ### <ST-KEY> <story name>
  **User story** (<Success|Exception>): <story text>
  Actor: <primary actor>. Goals: <GO-KEY> <name>, …
  #### Acceptance criteria
  From <SC-KEY> <scenario name>:
  1. WHEN the Visitor enters their payment details in the payment form, THE SYSTEM SHALL send the order total to the payment provider.
  …
  (no linked scenario: "No acceptance criteria yet: create a scenario for this story.")

  ### <UC-KEY> <use case name>          (use cases none of whose scenarios realize a story)
  **Use case**: <primary actor>: <text>
  #### Acceptance criteria
  (its primary scenario, then the others, as above)

  ## Constraints
  - <GO-KEY> <name>: <text>             (goals tagged constraint)
  ```
- **EARS from step roles (#468):**
  - Sub-scenarios are flattened, as in Gherkin.
  - PreCondition steps (and the steps of a PreCondition sub-scenario) become `WHILE <step>`,
    applied to every criterion of that scenario.
  - PRIMARY_ACTOR and NAMED steps collect as the trigger: `WHEN <actor> <action>`, with several
    joined by `AND`.
  - Each SYSTEM step closes a criterion: `[WHILE …,] [WHEN …,] THE SYSTEM SHALL <action>.`, and
    the trigger is cleared.
  - In an Exception scenario the trigger is `IF … THEN THE SYSTEM SHALL …`.
  - A step without a role, or a trailing actor step with no system step after it, is its own
    numbered line, quoted as written.
- **Base form after SHALL:** step actions are third person ("sends the order total"), so the
  first word is de-inflected by rule:
  - `ies` → `y`;
  - `sses`, `shes`, `ches`, `xes`, `zes` and `oes` lose `es`;
  - another final `s` (not `ss`) is dropped;
  - `is` → `be`, `has` → `have`.

  This is deterministic and needs no NLP, and the golden file covers each rule.
- **Actor wording:** the actor is named as the step reads in that use case (#468's rendering,
  shared with the Gherkin template): "the Visitor", "the Payment Provider".

## Contracts

| Kind | Name |
|---|---|
| REST read | story DTO gains `scenarios: EntityReferenceDto[]`; scenario DTO's `referencedBy` gains `Story` entries and the primary use case |
| Commands | `AddScenarioToStory`, `RemoveScenarioFromStory` |
| Report | `runReport(project, "requirements-ears")` (REST, MCP, CLI `requel report`) |
| Frontend | story editor `story-acceptance-criteria` section, `story-create-scenario` button; scenario editor `?story=` |

## Steps

1. Model and migration: `StoryImpl.scenarios` (ordered `@ManyToMany`), the inverse on
   `ScenarioImpl`, `V57__story_scenarios.sql`, and the delete cascades.
2. Commands, input DTOs, registrar, gateway allowlist, authorization.
3. Export (JAXB) and import (assembler, StAX), `project.xsd` and the 2.1 copy.
4. Read DTOs and `ProjectQueryController` (story, plus scenario `referencedBy` with the
   primary-use-case fix).
5. XSLT generator and registration in `builtin-history.txt` and `ALL`.
6. Frontend: the story editor section and action, the scenario editor `?story=` and Referenced
   By, and the services.
7. Tests:
   - `Project2RequirementsXsltTest` against `emit/requirements-fixture.xml` and its golden
     `.md`. It covers: a story with a Primary and an Exception scenario, PreCondition, NAMED,
     no-role, trailing-actor and sub-scenario steps, each de-inflection rule, a story with no
     criteria, a use case with no story, and constraints.
   - Commands IT, including authorization and refusing a scenario from another project.
   - Delete cascades on H2 and MySQL.
   - XML round trip.
   - `WebApplicationDomainIT`: Check out's requirements render WHEN / SHALL (the AC).
   - Angular specs for the story section, the create action and `?story=`, plus the scenario
     editor's Referenced By.
   - e2e `story-criteria-578`: create a scenario for a story, which opens linked; add an
     existing one; the report lists them.
8. Docs:
   - `doc/guides/emit-requirements-format.md` (the format contract, like the Gherkin one);
   - the guide's stories section and reports list;
   - the release plan sizes: #578 3 → 5 and #581 2 → 3, epic 46 → 49.

## Test plan

- `mvn clean verify`.
- Frontend: typecheck, lint, the full unit suite, and the #576 bundle check.
- e2e locally on a fresh MySQL: `story-criteria-578`, `stories`, `scenarios`, `use-cases`,
  `domains-516`.

## Out of scope

- Kiro's `design.md` and `tasks.md` (#588, phase 3).
- NLP-based verb forms; the rule set is enough for step wording.
- Reordering a story's scenarios in the app. The order is the order they were added; remove and
  re-add to change it.

## Risks

- **New join table and delete paths:** the #247 and #248 lessons apply. No upward REFRESH
  cascade, and a MySQL IT for the delete order.
- **De-inflection misses an irregular verb:** the output stays readable ("SHALL go" from "goes";
  "SHALL" plus an unknown form at worst), and the golden file pins the behaviour.
- **Size:** 5 points; if the UI half runs long, it is still one PR (one PR per ticket).

## AC mapping

| AC | Covered by |
|---|---|
| Byte-stable output (golden file) | `Project2RequirementsXsltTest` |
| Web Application Check out renders WHEN / SHALL | `WebApplicationDomainIT` |
| The story action creates a linked scenario and opens it | e2e `story-criteria-578`, story-editor spec |
