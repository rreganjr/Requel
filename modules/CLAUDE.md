# Backend: `modules/`

Read this before you change Java, SQL or a backend test. The root `CLAUDE.md` applies too.

## Modules

Domain modules hold interfaces and rules, `-jpa` modules hold persistence. **Dependencies point
downward: a domain module never depends on a JPA module.** `project-domain` depends on `dictionary-jpa`:
that is old, so don't add another. The poms say what depends on what.
`doc/architecture/MODULARIZATION_PLAN.md` is the plan the split began with, and names modules that were
never made.

| Group | Modules | What they hold |
|---|---|---|
| Foundation | `platform-core`, `platform-identity` | Shared exceptions, repository, command and validation bases; identity, auth, password hashing |
| Users | `user-domain`, `user-jpa` | Users and roles |
| Projects | `project-domain`, `project-jpa` | The core aggregate: projects, goals, actors, stories, scenarios, stakeholders |
| Annotations | `annotation-domain`, `annotation-jpa` | The IBIS discussion layer: issues, positions, arguments, on any entity |
| Tags | `tagging-domain`, `tagging-jpa` | Tags and tag categories |
| Language | `nlp-jpa`, `nlp-data`, `dictionary-jpa` | CoreNLP and OpenNLP; the NLP data jar; the spelling lexicon |
| Files | `domain-format`, `utils-jaxb` | The domain file format and its checker (JDK only); the classes that read project XML |
| Assistants | `assistant-api`, `assistant-core`, `assistant-ai`, `assistant-legacy-nlp` | The assistant contracts; dispatch and runs; provider-neutral AI; the old NLP assistants |
| API | `service-api`, `service-impl` | Command and query contracts; controllers, security, SSE |
| Clients | `gateway-api`, `gateway-rest-client`, `mcp-server`, `requel-cli` | The gateway used by outside tools; its REST client; the MCP tools; the command line |
| Application | `requel-app` | The Spring Boot entry point, Flyway migrations and most integration tests |
| Report only | `coverage-report` | The one JaCoCo aggregate that CI uploads |

Assistants analyze a project in the background and add notes and issues to its elements. An issue's
positions can carry an automated fix. New work goes in the AI assistants and the MCP tools, not in
the old NLP ones.

## How it works

- **Writes:** `POST /api/commands/{commandType}`. Each domain has a registrar in `service-impl` that
  registers its command types at startup. Commands implement `ApiCommand<T>` for their input.
- **Reads:** `GET /api/...` query endpoints.
- **Authorization:** `AuthorizingCommandHandler` checks `getAuthorizationRequirement()` before a command
  runs, but only on an `AuthorizableCommand`. **A command that doesn't implement it, or returns null,
  runs unchecked.** See `doc/architecture/AUTH_ARCH.md`.
- **After a write,** `AnalysisInvokingCommandHandler` starts the assistants.
- **Repositories:** interfaces in the domain modules, implementations in the JPA modules, from
  `AbstractRepository` and `AbstractJpaRepository`.
- **Annotations** reach any entity through `AnnotatableTypeRegistry`, which maps a discriminator to
  a type. `project-jpa` registers its types in `ProjectAnnotatableRegistryConfiguration`.
- **XML import** reads the file as a stream, and an `AggregateAssembler` for each type builds its items.
  `ImportUnitOfWork` resolves the references between them. `doc/architecture/unmarshalling_plan.md` is
  the design it began with, and still describes the patchers that this replaced.
- **Database:** MySQL 8.4 with Flyway in production
  (`requel-app/src/main/resources/db/migration/`). Tests use H2 in MySQL mode with `create-drop` and
  no Flyway (`requel-app/src/test/resources/application-test.properties`).

## Rules

- **Keep domain code free of persistence.** No repository access from an entity constructor or a
  JAXB hook.
- **The annotation modules never import a project class.** Use the registry.
- **XML must stay compatible with `doc/samples/project.xsd`.** A change to a JAXB mapping needs a
  round-trip test.
- **Never cascade `REFRESH` upward,** from a child to its parent or owner (entity to project,
  anything to user, role to projects). `em.refresh` follows every such edge, and one of them once
  turned a refresh into a reload of the whole database (#247: 300,000 statements for one delete).
- **A new command implements `AuthorizableCommand`,** and gets a case in `AuthorizationIT`.
- **JSON is Jackson 3 (`tools.jackson`) with Jackson 2's defaults,** so the API and the stored JSON stay as
  they were. The application's `ObjectMapper` has them. A mapper made by hand starts from
  `JsonMapper.builderWithJackson2Defaults()`, and a REST client outside the server from
  `RestClients.builder()`. `ApiJsonContractIT` pins the API's JSON.
- **MySQL refuses a select of more than 61 tables.** `hibernate.max_fetch_depth` and
  `AnyCollectionPersister` (for `@ManyToAny`) keep Hibernate below that. Don't take them out, and try a
  new eager link on MySQL.
- **Import code goes through `AggregateAssembler` and `ImportUnitOfWork`.** Don't add another way in.
- **In an import, link an item only once it is in its project.** A restore imports into a saved project,
  where any query saves what is linked so far, and fails on an item that has no project yet (#688).
- **A new migration takes the next free number when you hand it over,** not when the ticket starts. A
  hotfix takes a dotted one (`V20.1__`): see `doc/guides/RELEASE_PROCESS.md`, "Database migrations".
  Applied migrations are never edited (root `CLAUDE.md`).
- **NLP data never goes back under `src/main/resources`.** A change is a new data release
  (`doc/guides/NLP_DATA.md`).
- **A new module with main code** must be added to `modules/coverage-report/pom.xml`, or CI fails.

## Tests

JUnit 6. Unit tests sit in their own module. Tests that need the application are in `requel-app`:
commands, REST (MockMvc), repositories, authorization, XML round trips. Coverage must stay at 80% for
the backend and for the lines a PR changes (`doc/guides/COVERAGE.md`).

Copy the pattern from these:

| For | Copy |
|---|---|
| Who may do what | `AuthorizationIT` |
| XML import and export | `ProjectXmlStreamingRoundTripIT` |
| Deletes, on H2 and on MySQL | `DeleteProjectIT`, `DeleteProjectMySqlIT`, `DeleteCascadeIT` |
| Mapping of annotations to entities | `AnnotationAnyMappingTest` |

- **Tests share one H2 database per Spring context,** and `requel-app`'s run in two JVMs at once, each
  with its own. Which classes share a database changes from run to run. Never assume an id value, an
  empty table, or that your row is the second one.
- **The two JVMs share the disk.** Give a file in `target/` or the temp folder a name no other test
  uses, and don't count files there. `-DforkCount=1` runs one JVM, to check whether a failure comes
  from this.
- **Ids from different tables collide.** Each table counts from 1, so a story id can equal a use case
  id, depending on which tests ran first. If you need an id that is not also another type's id,
  create rows until that is true (`CommandGatewayIT`, the `storyId2` loop).
- **Build the end state of a race with `JdbcTemplate`.** A single-threaded test never reaches code
  that only matters under concurrency. Insert or delete the join rows directly, then run the command.
- **H2 is not MySQL.** Foreign key order, lock waits and orphan rows only fail on MySQL. Anything that
  touches deletes or join tables also gets a `@Testcontainers` subclass, like `DeleteProjectMySqlIT`.
  **Without Docker those tests are skipped, not failed,** so a green run there says nothing about MySQL.

## Where to read more

- `doc/architecture/USER_AND_STAKEHOLDER_MODEL.md`: how users and stakeholders relate
- `doc/architecture/SOLUTION_ELEMENTS.md`: the solution side of a project
- `doc/architecture/DICTIONARY_LOADING.md`: the two ways the dictionary is loaded
- `doc/guides/DOMAINS.md`: the domain file format
