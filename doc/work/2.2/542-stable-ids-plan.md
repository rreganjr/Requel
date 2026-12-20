# #542 — Stable requirement IDs: cite goals, stories, use cases and scenarios by key

https://github.com/rreganjr/Requel/issues/542

Branch `542-stable-ids` from `release/2.2`, PR to `release/2.2`. Size 3.

## Summary

Every goal, story, actor, use case, scenario, step and glossary term gets a short key that a commit,
test, task list or emitted spec can cite, such as `GO-7Q2K9M`. A key is a two-letter type prefix
and six random characters. The entity sets it once, when it is first saved, and it never changes
after that: not on an edit, not on a rename, and not on export and import. Steps get keys of
their own, because one step can be shared by several scenarios. The key shows in every DTO, in the
gateway, MCP and CLI reads, the editor headers, the list pages, the traceability page, and the
two bundled generators. A read can also find an entity by its key.

Review against the tree: the issue is still needed. Nothing cites entities today except the
export ids (`GOL_12`), which come from database ids, and the ticket emit's creation-order
numbering. Two of the issue's choices changed in review (decisions 1 and 2): keys are random
rather than taken from a per-type counter, so the counter criteria are replaced (see the AC
table).

## Locked decisions

1. **Random keys, not a counter** (decided in review). Keys are used mostly in links, generated
   files and backups, so creation order and gap-free numbering don't matter. A random key needs no
   counter row, no lock, no Hibernate hook, and nothing to coordinate between servers. Its
   costs:
   - keys don't sort by age;
   - two entities can draw the same key, which decision 4 handles.
2. **Format: a fixed two-letter prefix, a hyphen, six Crockford base32 characters.**
   - The prefixes are `GO` goal, `ST` story, `AC` actor, `UC` use case, `SC` scenario, `SP`
     step and `GT` glossary term.
   - One letter is too few: S already means story, scenario, step and stakeholder. Two letters
     leave room for later types, such as `SH` for a stakeholder or `IS` for an issue.
   - Crockford base32 (`0-9`, `A-Z` without `I`, `L`, `O` and `U`) has no look-alike characters
     and no accidental words. A lookup is case-insensitive and maps `O` to `0`, and `I` or `L`
     to `1`.
   - Six characters give about 10^9 keys per project and type.
3. **Steps get their own key, `SP-…`** (changed in review; the issue proposed `SC-7.3`).
   - A step is an entity of its own, and `scenario_steps` lets several scenarios share one step.
     A position cites one use of a step, so a shared step would have several citations, and
     inserting a step would change them. The key cites the step itself.
   - Lists still show the position. A scenario's step list reads `3. SP-2M8RXQ …`, so
     "step 3 of SC-4HX0TA" is still a way to find a step, but it is not the citation.
   - `ConvertStepToScenario` builds a new scenario and deletes the step, so the scenario gets a
     new `SC` key and the step's `SP` key is retired with it. No key changes in place.
4. **The entity assigns the key.** A `@PrePersist` method on each keyed entity sets the key when
   it is still null, using a `SecureRandom` in a small `EntityKeys` helper in project-domain.
   - This works however the entity is created: commands, positions, NLP-added terms, cascade,
     copies, and import of an old file that has no keys. No repository is involved, so the domain
     stays persistence-ignorant.
   - Each table gets a unique constraint on (`projectordomain_id`, `entity_key`). The odds of a
     clash are about 1 in 2,000 for a project's first 1,000 entities of one type.
   - A clash is a violation of a constraint named `uk_<table>_entity_key`.
     `RetryOnLockFailuresCommandHandler` retries the outermost command for it: the retry runs in
     a fresh transaction, creates a new entity, and so draws a new key.
5. **Import keeps keys and rejects duplicates** (decided in review). Keys in the XML are kept,
   including when importing into a new project or restoring a baseline (#500). An entity with no
   key (a file from before this change) gets a new key when it is saved. The import fails, naming
   the key, if the file has:
   - a key with the wrong prefix for its element;
   - a key that isn't well-formed;
   - two entities of one type with the same key.
6. **Key wins on lookup** (decided in review). Wherever a read takes text that could name an
   entity (search, and the new `getEntityByKey`), text matching `^[A-Za-z]{2}-[0-9A-Za-z]{6}$`
   with a known prefix is looked up by key. Anything else is looked up as before. A goal
   literally named `GO-7Q2K9M` is still reachable by id.
7. **The backfill runs at startup, not in SQL.** V48 adds a nullable `entity_key` column and the
   unique constraints. `EntityKeyBackfillInitializer`, an `AbstractSystemInitializer` like the
   others, then keys every row that has none, using the same generator. This works the same on
   H2 and MySQL, handles a clash in Java (it draws again), and after the first run each startup
   costs one indexed query per table. Generating random keys in plain SQL can't do that: a clash
   would fail the migration.
8. **Copies get new keys.** Copy commands build new entities, so `@PrePersist` gives them a key.
   Copy constructors must not copy `entityKey`.
9. **Only the project is the key's scope.** Output that crosses projects (none today) qualifies
   it as `<project>:GO-7Q2K9M`. The project name is not part of the stored key, so renaming a
   project changes no keys.
10. **One ticket, one PR.**

## Contract

Domain:

```java
// project-domain
public interface Keyed {            // Goal, Story, Actor, UseCase, Step (and Scenario), GlossaryTerm
    String getEntityKey();          // "GO-7Q2K9M"; null only before the first save
}
public final class EntityKeys {
    static String next(String prefix);                 // prefix + "-" + 6 Crockford chars
    static Optional<String> normalize(String text);    // canonical form, or empty if not a key
    static String prefixFor(Class<?> keyedType);       // GO, ST, AC, UC, SC, SP, GT
}
```

Schema, V48 `entity_keys`:

- `entity_key varchar(9)` on `goals`, `stories`, `actors`, `usecases`, `scenarios` and `terms`.
  `scenarios` holds both steps (`SP-`) and scenarios (`SC-`), so one constraint covers both;
- `uk_<table>_entity_key unique (projectordomain_id, entity_key)` on each of those tables. Both
  MySQL and H2 allow repeated nulls in a unique index.

XML (`project.xsd`): an optional `key` attribute on `goal`, `story`, `actor`, `useCase`,
`scenario`, `step` and `glossaryTerm`, typed by pattern. Optional so older files still validate.

DTOs:

- `entityKey` on every entity DTO and content DTO: `GoalDto`, `StoryDto`, `ActorDto`,
  `UseCaseDto`, `ScenarioDto`, the step DTOs, `GlossaryTermDto`, and their `*ContentDto`s;
- also on `EntityReferenceDto`, `ProjectSearchResultDto`, the tree nodes and `GoalTraceDto`;
- `ProjectContentDto` and `getProjectContext` carry it through those DTOs.

Reads:

- `QueryGateway.getEntityByKey(projectName, key)` returns an `EntityReferenceDto` (type, id, name,
  key), or 404 when no entity has that key;
- `GET /api/projects/{name}/entities/by-key/{key}`, the gateway route, `RestQueryGateway`;
- the MCP tool `getEntityByKey`, described in `QueryDescriptions`;
- the CLI command `requel entity-key <project> <key>`;
- `searchProjectEntities`: a query that is a key returns that entity first (decision 6).

## Steps

1. **Domain:** `Keyed` and `EntityKeys` (generator, normalizer, prefixes), with unit tests.
2. **JPA:** an `entityKey` property on the six entity classes (`StepImpl` carries it for steps
   and, through `ScenarioImpl`, scenarios, with the prefix chosen by class), with `@Column(name="entity_key",
   length=9)`, `@XmlAttribute(name="key")`, a `@PrePersist` that assigns it, and the unique
   constraint in each `@Table`. Check that copy constructors and `ConvertStepToScenario` leave
   the key unset.
3. **V48** `entity_keys.sql`: the columns and constraints.
4. **`EntityKeyBackfillInitializer`:** for each keyed table, select the ids with a null key, set
   a key (in `scenarios`, `SC` or `SP` by the row's discriminator), and on a constraint violation
   draw again.
5. **Retry:** `RetryOnLockFailuresCommandHandler` treats a `uk_*_entity_key` violation as
   retryable, up to the existing limit.
   - The repository maps the violation to a uniqueness conflict, an `EntityException`, which
     the handler otherwise rethrows without retrying.
   - So `ConstraintViolationExceptionAdapter` keeps the database's message, which names the
     constraint, for an entity-key violation.
   - The handler retries an `EntityException` (or an unmapped exception at commit) whose
     message names an `_entity_key` constraint.
6. **Import:** the assemblers keep `key`, check its form and prefix, and reject duplicates of one
   type in a file (decision 5), with the import's usual error reporting.
7. **DTOs and reads:** add `entityKey` to the DTOs and mappers; add `getEntityByKey` to the
   controller, the gateway (in-process, REST and policy), MCP and the CLI; make search put an
   exact key match first.
8. **Generators:**
   - `project2ticket-md.xslt` prints the key in place of `position()` numbering. It still sorts
     by id, so the emit stays byte-stable (#275);
   - `project2html.xslt` shows the key beside each entity heading;
   - scenario steps keep their numbering and show the step's key beside it.
9. **Angular:**
   - editor headers show the key with a copy button;
   - list pages (goals, stories, actors, use cases, scenarios, terms) get a Key column that can
     be sorted and filtered;
   - the traceability page, the steps list (#505) and each scenario's step list show keys;
   - the search box accepts a key.
10. **Docs:** a "Requirement keys" section in the user guide, the CLI example in the
    integrations guide, and `project.xsd`.

## Test plan

- **`EntityKeysTest`** (unit): format, alphabet, prefixes, normalization of case and look-alike
  characters, and rejection of bad input.
- **`EntityKeyIT`:**
  - create one entity of each type and check each gets a key with the right prefix;
  - edit and rename, and check the key is unchanged;
  - delete, create again, and check the keys differ;
  - copy, and check the copy gets a new key;
  - a step shared by two scenarios has one key, the same in both;
  - convert a step to a scenario, and check the new scenario has an `SC` key and the step's
    `SP` key is gone.
- **Clash retry:** in `EntityKeyIT`, insert a row by `JdbcTemplate` that holds a key, make the
  generator return that key once (a test seam on `EntityKeys`), create an entity, and check the
  command succeeds with a different key.
- **`EntityKeyBackfillIT`:** null the keys with `JdbcTemplate`, run the initializer, and check
  every keyed row has a well-formed key, unique per project and type, with `SC` on scenario rows
  and `SP` on step rows.
- **`EntityKeyMigrationMySqlIT`** (Testcontainers): V48 applies, and on MySQL the unique
  constraint rejects a duplicate and allows repeated nulls.
- **Import, in `ProjectXmlStreamingRoundTripIT` or a new IT:**
  - an export imported into a new project keeps every key, and a new entity there gets a fresh
    key;
  - a file without keys imports and gets keys;
  - a duplicate key, a wrong prefix or a malformed key each fail the import, naming the key.
- **Ticket emit:** keys in place of numbers, the same bytes on a second run, and deleting a goal
  leaves the other goals' lines unchanged.
- **Gateway:**
  - `getEntityByKey` finds each type, case- and look-alike-insensitively, and returns 404 for an
    unknown key;
  - search ranks an exact key first;
  - MCP `McpReadServiceTest` and CLI `QueryCommandsTest` cases.
- **Angular specs:** the header key and copy button, the Key column, traceability, and step keys
  in the step lists.
- **e2e:** create a goal, copy its key from the header, search for the key, and land on the goal.

## Folded in

- `BaselineMigrationMySqlIT` on `release/2.2` still has #500's 1 MB blob and the
  `--max-allowed-packet` flag, which fails on a local Docker MySQL (the 256 KB version was never
  committed). It goes back to the 256 KB version that passed.

## Out of scope

- Code and test links (`IMPLEMENTED_BY`, `VERIFIED_BY`), and scoped or delta emit.
- Gherkin tags: #496 adds them once this lands. ReqIF identifiers: #512.
- Keys on stakeholders or issues.
- User-editable keys or custom prefixes.

## Risks

- **A clash at create** is retried, and a clash during the backfill draws again. Neither is
  visible to the user.
- **Import of a file whose keys clash with each other** fails by design (decision 5). An import
  into a new project can't clash with existing keys, because keys are per project.
- **Every editor header changes.** #501 changed them recently, so this follows the same pattern.

## Acceptance criteria → where

| Criterion (as revised in review) | Where |
|---|---|
| A new entity gets a key for its type, and deleting it doesn't free that key for reuse by design (random, unique per project) | `EntityKeyIT` |
| Renaming or editing an entity keeps its key | `EntityKeyIT` |
| After the upgrade every existing entity has a key, unique per project and type (replaces "in creation order, no gaps") | `EntityKeyBackfillIT`, `EntityKeyMigrationMySqlIT` |
| Export then import into a new project keeps every key, and the next new entity gets a fresh one (replaces "continues the counter") | the import IT |
| The ticket emit shows keys, and deleting a goal doesn't renumber the others | ticket emit test |
| A gateway read finds an entity by key | gateway, MCP and CLI tests |
