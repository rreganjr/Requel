# #705 Move to Spring Boot 4.2 and Spring AI 2.1

https://github.com/rreganjr/Requel/issues/705

Branch `705-spring-boot-4` from `release/2.4` at `549ae62d`. PR to `release/2.4`. No migration.

## Summary

Spring Boot 3.5.16 to 4.2.1 and Spring AI 1.1.7 to 2.1.1, the newest patch versions on Maven Central on January 2, 2027.
Everything that Boot manages moves with them. A user should see no difference, and neither should a client of the API, the
command line, or an MCP client.

| | Before | After |
|---|---|---|
| Spring Boot | 3.5.16 | 4.2.1 |
| Spring Framework | 6.2 | 7.1.1 |
| Spring Security, with the authorization server | 6.5 | 7.2.1 |
| Spring AI | 1.1.7 | 2.1.1 |
| Hibernate | 6.6 | 7.4.18 |
| Jackson | 2.21 | 3.1.9 |
| Tomcat | 10.1 | 11.0.30 |
| Flyway | 11 | 12.11.0 |
| MySQL Connector/J | 8.4.0, pinned | 26.10.0, Boot's |
| H2 (tests) | 2.3 | 2.5.252 |
| Testcontainers | 1.21 | 2.0.5 |
| JUnit | 5 | 6.1.3 |

## Decided without Ron

1. **Jackson 3 now, or behind the bridge?** Now. The bridge (`spring-boot-jackson2`) is deprecated from its first release,
   Spring Framework 7.1 no longer finds Jackson 2 by itself, and Spring AI 2.1 and the MCP SDK use Jackson 3 either way, so
   with the bridge Requel's own code would use another JSON library than everything around it. What Requel uses of Jackson is
   small: an `ObjectMapper`, `JsonNode` and one exception. The bridge would also leave an acceptance criterion open (a
   ticket that says when it goes).
   *If you choose the bridge:* the imports go back, and the bridge needs a ticket with an end date.
2. **The "classic" starters?** No. Each module names the starter it uses. The classic ones are deprecated and put every Boot
   module on the classpath. *If you choose them:* one starter replaces the named ones, and a later ticket takes it out.
3. **Keep Jackson 2's defaults for the API?** Yes, with `spring.jackson.use-jackson2-defaults=true`. Jackson 3 sorts
   properties by name, writes enums with `toString()`, and refuses a null for a primitive. Any of these changes the API.
   *If you choose the new defaults:* take the line out, and `ApiJsonContractIT` shows each difference.
4. **MySQL Connector/J: keep 8.4.0, or take Boot's?** Boot's, 26.10.0. The pin came with the split into modules (#9), which
   gives no reason for it. *If you want the pin back:* one version in `modules/requel-app/pom.xml`.
5. **How long may an AI request take?** 30 minutes. Spring AI now gives up after 60 seconds by default, where Requel set no
   limit before, and `doc/guides/AI_ASSISTANT_SETUP.md` has local models that take up to 4 minutes. It is set in the property
   files, and `SPRING_AI_OPENAI_TIMEOUT` changes it. The limit is per try, and a try that runs into it is repeated, so a
   model that never answers can hold a run for 2 hours. *If you want another limit:* two property files.
6. **`REQUEL_AI_MAX_RETRIES` counts retries.** It was passed on as the number of attempts, so 3 meant two retries. Spring AI 2
   counts retries, as the name and the guide say, so 3 now means three. *If you want two:* change the default to 2.
7. **Liveness and readiness probes?** Off. Spring Boot 4 turns them on, which adds two addresses and a `groups` field to
   `/actuator/health`. Nothing in Requel asks for them. On Kubernetes and Cloud Foundry they were on in 2.3 too, because
   Spring Boot 3.5 turns them on there, and now they are off there as well: `INSTALL.md` says how to get them back.
   *If you want them:* take one line out of `application.properties`.
8. **Who checks the arguments of an MCP tool?** Requel, as before. The MCP SDK can do it now, but its answer doesn't name the
   arguments that a tool takes, and an assistant that gets a name wrong needs that. *If you want the SDK's check:* take out
   `requelMcpServerCustomizer()`.
9. **How are the elements of a `@ManyToAny` collection loaded?** One by one, as before. Hibernate 7.4 joins every type they may
   have into one select, which MySQL refuses, and has no setting for it. `AnyCollectionPersister` in `platform-core` turns
   that off, through `hibernate.persister.resolver`. It uses Hibernate's internal interfaces, so a later Hibernate may ask
   for a change there. *If you don't want the class:* the links on these entities have to become lazy first, which is a
   ticket of its own.
10. **Send the temperature that 2.3 sent?** Yes, where that is possible. Spring AI 1 sent 0.7 to OpenAI, Ollama and Gemini and
    0.8 to Anthropic when nothing was set. Spring AI 2 sends none. `application.properties` now sets 0.7, so the first three
    get what they got. A value that an installation set keeps working, also under the name of 2.3
    (`spring.ai.openai.chat.options.temperature`). Some newer models refuse a temperature: with
    `SPRING_AI_OPENAI_CHAT_TEMPERATURE` set to nothing, none is sent.
    **Anthropic can't get one any more.** Its client now uses version `2026-10-21` of the API, which refuses a temperature for
    every model. Spring AI leaves it out and writes a warning for each call, so a 0.8 in the property file would only fill
    the log. By Anthropic's documentation, models from Claude 4.7 on refused 0.8 before too. That includes
    `claude-sonnet-5-5`, which the profile uses by default, so 2.3 may have failed there (Assumed: nobody called it).
    *If you want the provider's own default everywhere:* take one line out of `application.properties`.
11. **May `REQUEL_AI_COMPLETIONS_PATH` go in a minor release?** Yes, although `RELEASE_PROCESS.md` puts removed properties in a
    major release. Only the Gemini profile read it. No setting can take its place: Spring AI 2.1 has none for the path, and
    OpenAI's client, which it uses, has `/chat/completions` in its code. What comes before that can still be set, in
    `REQUEL_AI_BASE_URL`. If the variable is set, a warning at startup says so.
    *If you want to keep it:* code of our own has to rewrite the address of each request (Spring AI has a hook for that,
    `OpenAiHttpClientBuilderCustomizer`), or Spring AI 2.1 waits for 3.0.

## Guides read, and what each changed here

| Guide | What it changed here |
|---|---|
| Spring Boot 4.0 migration guide and release notes | The starters have new names (`-webmvc`, `-webservices`, `-security-oauth2-*`), and Flyway, MockMvc, Security's test support and `TestRestTemplate` have a module of their own. `EntityScan`, the health endpoint and other classes moved to another package. `@MockBean` is `@MockitoBean`. Jackson 3. The liveness and readiness probes are on by default: turned off |
| Spring Boot 4.1 release notes | Nothing: `layertools` is gone, and Requel's image doesn't use it |
| Spring Boot 4.2 release notes | `RestTemplate` and `TestRestTemplate` are deprecated. They still work and are still used. Redirects of Tomcat are relative |
| Spring Framework 7.0 and 7.1 release notes | `spring-jcl` is gone and Commons Logging itself takes its place, so the exclusions of Commons Logging are gone, in the poms and in the command line jar. `HttpHeaders` is no longer a map |
| Spring Security 7.0 migration guide, 6.5 "Preparing for 7.0" (web, OAuth 2.0), what's new in 7.0, 7.1 and 7.2 | The authorization server is part of Spring Security: its configuration classes moved, and its configurer is made with `new`. The redirect to the login page is relative. Spring Security now says by itself where the metadata of a protected resource is, so the MCP 401 had that address twice: fixed. The endpoint for the device flow is off by default: left off, no client of Requel's may use it |
| Hibernate 7.0 to 7.4 migration guides | `Session.save()` is gone: `AbstractJpaRepository.insertNew`. `@Where`, `@IndexColumn` and Hibernate's `@Table` and `@Index` have successors. The classes behind the `@Any` mappings changed. **A deadlock and a lock wait are now one family of exceptions**, so the retry of commands had to tell them apart another way |
| Spring AI "Upgrading to 2.0" and "2.1", the MCP and Anthropic guides | The OpenAI client appends only `/chat/completions`, so the base URL ends in `/v1`. The properties have no `.options` in their names. A request is given up after 60 seconds: set to 30 minutes. The MCP SDK checks tool arguments itself: turned off, since Requel does |
| Jackson 3 migration guide and JSTEP-2 (changed defaults) | The packages, `JacksonException` is unchecked, `asText` is `asString`. Mappers made by hand keep Jackson 2's defaults |
| JUnit 6.0 release notes | Nothing |
| Testcontainers 2 | The artifacts have new names, and `MySQLContainer` has a new package and no type parameter |

## Contracts that must not change

- The JSON of `/api/**`: names, order, dates, nulls, enums, and what happens to an unknown field.
- The JSON kept in the database: assistant runs, provenance notes, definitions, the project fingerprint.
- The schema. Hibernate's mapping must still fit the tables that the Flyway migrations of 2.3 make.
- The project XML.
- Sign-in, API tokens, the OAuth endpoints and their metadata, `/api/mcp`.
- The `REQUEL_AI_*` variables and what they mean.

## Steps

1. Pin today's behavior on the base: a test of the serialized form of typical API objects, and of requests with an unknown
   field, a null or an enum. It has to pass on both versions.
2. Versions and starters in the poms.
3. Main code: packages that moved, Jackson 3, Security 7, Hibernate 7, Spring AI 2.1 and the MCP SDK.
4. Tests: `@MockitoBean`, Testcontainers 2, moved test packages. No test is removed or skipped.
5. Properties, above all the five `application-ai-*` files.
6. Checks that the test suite doesn't do: a 2.3 database, a 2.3 command line and a 2.3 MCP client, the Docker image.
7. Docs that name a version.

## Test plan

- `mvn clean verify`, with Docker, and the counts compared with the base.
- The pinned JSON test on both versions.
- A MySQL database made by the base, started with the new jar: no migration runs, the schema stays as it is, and both
  versions of Hibernate expect the same tables and columns.
- The base's command line jar against the new server, and an MCP client that speaks the protocol version of 2.3.
- Each AI profile against a stand-in server that records the request it gets.
- The frontend gates are not needed: nothing under `requel-angular/` changes.

## What was built

The steps above, in that order. What the guides don't say, and a test or a comparison with the base showed:

| Found | What it did | Fix |
|---|---|---|
| Hibernate 7.4 joins the types of a `@ManyToAny` collection into the select of the collection | 76 to 406 tables in one select. MySQL stops at 61: "Too many tables". A scenario loaded that way had `null` in place of its steps | `AnyCollectionPersister` (decision 9), and four tests in `AnnotationAnyMappingTest` |
| Hibernate 6 set `hibernate.max_fetch_depth=2` by itself for MySQL, 7.4 doesn't | The same error, for a select of 93 tables | The setting is in `application.properties` |
| Hibernate 7.4 checks the `targetEntity` of a mapping | The application didn't start: `ProjectTeamImpl.members` named the parent class | It names `UserStakeholderImpl`. Same table, same key |
| In Hibernate 7 a lock wait and a deadlock are the same family of exceptions | The retry of a command would have treated one as the other | `RetryOnLockFailuresCommandHandler`, `ExceptionMapper` and `ProjectRetryGuard` tell them apart, and the tests cover both |
| Jackson 3 ends an annotated date in `Z`, not `+00:00`, whatever the setting says | `lastActivityAt` of a project looked different | The pattern is on the field. `ApiJsonContractIT` and `ProjectQueryControllerTest` pin it |
| A REST client made outside the server reads JSON with Jackson 3's defaults | The command line refused an answer that lacks a number or a flag | `RestClients.builder()` in `gateway-rest-client` |
| `valueToTree()` and `convertValue()` throw `JacksonException`, where Jackson 2 threw `IllegalArgumentException`. Jackson's own comments still name the old one | The check of a review's evidence caught the old one, so context that can't be written as JSON would have stopped it there. The effect is small: the same context goes into the prompt, and there such a review stops in 2.3 too | `DefinitionExecutorAssistant` catches the new one, with a test that failed before. Every other use was read, and none is wrong |
| `asString()` of a JSON null is empty, where `asText()` was `"null"` | Nothing in the main code: each use was read. One test compared with `"null"` | The test |
| Since Spring 7 the entity manager factory can be injected as an `EntityManager` too | `AnnotationQueryControllerTest` replaced the wrong bean | The mock has the bean's name |
| The Anthropic client sends the key as `Authorization: Bearer`, not `x-api-key` | Nothing with Anthropic itself, whose documentation names both | A line in `doc/guides/AI_ASSISTANT_SETUP.md` |
| The OpenAI client has no setting for the end of the path | `REQUEL_AI_COMPLETIONS_PATH`, which the Gemini profile read, has no successor | A warning at startup from `AiConfiguration`, and the same guide (decision 11) |
| `/v1` is added to the base URL in the property file, as text | With a slash at the end of `REQUEL_AI_BASE_URL`, the request goes to `//v1/chat/completions`. 2.3 took either | The same guide says to leave the slash out. The URL doesn't pass through Requel's code |
| Spring Security 7 adds `resource_metadata` to a 401 by itself | The 401 of `/api/mcp` named the address twice | `McpAuthenticationEntryPoint` tells Spring Security the address, and adds nothing. A test in `McpStreamableHttpIT` |

**Versions that were pinned.** Gone: MySQL Connector/J, Commons Lang and JAXB, which Boot has too. Kept: the
Maven plugins that Requel pins, and what Boot doesn't manage. Jackson 2 is still in the jar, because jjwt and the clients
of OpenAI and Anthropic use it. Requel's own code doesn't.

**Left as it is, and deprecated:** `@GenericGenerator` in `Word`, `TestRestTemplate` in `FallbackSecurityIT`, and `@Temporal`
(23 places), for which Hibernate now writes about 40 warnings at startup. The native queries that work around the
`@ManyToAny` bugs of Hibernate 6.5 stay too.

**What a client can still notice,** none of it in the JSON of an answer that succeeds:

- An error in the JSON of a command ends in `at [No location information]`, where it ended in `at [Source: UNKNOWN; ...]`.
- The content type of an error that a filter writes is `application/json`, without `;charset=UTF-8`.
- The `Vary` header is missing from addresses outside `/api`.
- The fields of `/actuator/health` come in another order, and some metrics of Spring Security's filters have another name.
- The OAuth metadata no longer lists the device flow. No client could use it: Requel registers each one for a sign-in in the
  browser, or for its own credentials.
- An MCP client that calls a method that doesn't exist gets an error. Before, the answer never ended.
- Signing in on the OAuth pages redirects to a relative address. A browser does the same with it.
- The jar is about 150 MB larger: 75 MB is OpenAI's own client and 52 MB is Anthropic's, which Spring AI 2 uses.

## What was checked

**`mvn clean verify`,** with Docker, so that the MySQL tests run:

| | Tests | Failed | Skipped | Classes |
|---|---|---|---|---|
| Base `549ae62d`, in CI | 3764 | 0 | 30 | 440 |
| This change | 3838 | 0 | 30 | 447 |

The 74 more are new: 35 for the coverage, which are listed below, and before them 22 in `ApiJsonContractIT`, 10 in `AiProfilesStandInTest`, 2 in `AiConfigurationTest`, and 5 in classes
that were there. The 30 skipped ones are the same tests on both sides. No test is removed. CI passed on the first commit,
`ecd0c03e`, and on the second, `a509e02d`, with the answers to the review.

**Coverage: found red by CI, and fixed.** The check `codecov/patch` was red on `a509e02d`: a test ran 71.14% of the changed
lines, and the floor is 80% (`doc/guides/COVERAGE.md`). It is 98.73% now, 156 of 158 lines, in a report made on a
developer's machine, and Codecov checks it on the PR. The third commit adds 35 tests:

- Most are for JSON that can't be read or written. `JacksonException` is unchecked now, so the compiler no longer says when
  nobody catches it. The tests check what the caller gets: the message, the cause, or what is used in its place.
- Two are for `AnyCollectionPersister`. One stores an annotation with its links through a stateless session, which is the
  one place where Hibernate asks it to wrap a plain set. The other covers three methods that Hibernate 7.4 never calls.
- The rest are for arguments of an MCP tool and answers of an AI command line that aren't text.

Eight `catch` blocks are gone. Each was there for Jackson 2's checked exception, around a value that can always be written.
Two changed lines stay without a full test. `JpaAnnotationRepository` has a branch for an entity without its own list of
annotations, and there is none. `ProjectFingerprint` catches the error for a Java without SHA-256, which every Java has.

**Compared with the base.** `549ae62d` has the code of the released 2.3.0. Only the version number differs. A server built
from it made a MySQL 8.4 database with its own migrations, and got the sample project, an API token and two OAuth
sign-ins. The new jar then ran on that database (Verified, except where a line says otherwise):

| What | Result |
|---|---|
| Start | "Current version of schema: 66", "No migration necessary". The schema and Flyway's history are the same before and after |
| What Hibernate expects | Both versions wrote the schema that they would make: the same 120 tables with the same columns. One type differs, `char(1)` and `varchar(1)` for a yes or no, which MySQL reads the same. Requel doesn't let Hibernate validate (`ddl-auto=none`), and neither version would pass: each stops at a column that Flyway made with another type |
| 151 requests to the API, before and after | The same JSON, in values and in the order of the fields, apart from the list above. One stakeholder had more permissions: the server fills those in at each start, and the base does the same when it starts a second time (tried on a second database) |
| The project exported by the base | It imports, and exported again it differs only in the name, the ids and the revisions. Every export is valid against `project.xsd` |
| The command line of the base | 20 commands against the new server: the same exit codes and the same output |
| The new command line | The same, but for one error text about broken JSON, which no longer names the line |
| 46 MCP requests, with the protocol version that the base speaks | The same, apart from the unknown method above and one detail of an error. The fields of a tool's schema come in another order |
| Tokens of the base | The API token works. Both OAuth refresh tokens are redeemed. A new sign-in works, with registration and consent |

The API, MCP and OAuth requests came from a small program written for this, not from an assistant that people use. The
main code changed twice after these runs. After the change to `McpAuthenticationEntryPoint`, the 151 requests, the web
app's pages, the schema and the two answers of a 401 were checked again, and both 401s are what the base sends. The
temperature and the warning at startup came with the review. They touch only the AI settings, and the tests cover them.

**The number of SQL statements,** counted in the review on the sample project, with 265 annotations and 331 links. It doesn't
grow with the project:

| | Base | This change |
|---|---|---|
| Open issues | 60 | 63 |
| Traceability | 64 | 67 |
| Export | 673 | 676 |
| Search | 43 | 46 |
| Everything that the annotations are on | 290 | 291 |
| Delete the project | 619 | 624 |
| Lists of goals, stories, actors, scenarios, use cases and terms | the same | the same |

**The AI profiles.** `AiProfilesStandInTest` starts OpenAI, Ollama, Gemini and Anthropic with the property files that ship,
against a server that records the request. Path, model, token limit, temperature, key, retries and the reading of the answer
are checked.
An answer that takes 75 seconds is waited for (tried by hand). On the base the same four reviews pass, and a setting of one
retry made no second call, which is what decision 6 says. `ai-cli` runs a program and has `CliProviderReviewIT`.

**With a real model:** the `ai-ollama` profile with `gemma4:26b` on Ollama 0.40.14, thinking turned off as
`doc/guides/AI_ASSISTANT_SETUP.md` says, a context of 24,576 tokens, and a new MySQL database without the dictionary. The
project was the invented tool library of `scripts/ai-eval/`.

| What | Result | Time per call | Tokens in / out |
|---|---|---|---|
| Review of 3 use cases and 3 terms, one run each | 6 of 6 succeeded, no answer that couldn't be read. 11 findings, each stored as an issue. All 4 flaws that the evaluation expects were found | 9 to 38 s | 2,311 to 3,247 / 52 to 647 |
| The policy review that goes with each | 6 of 6 succeeded, no findings, as expected | 4 to 19 s | 2,166 to 2,272 / 32 to 44 |
| Import of a short Markdown document | Session `READY`, 5 candidates stored: a goal, a story, a use case with steps, an actor and a term | 19 s | 2,136 / 712 |

It wasn't run on the base for comparison, because nothing failed. The run was before decision 10, so Ollama's own temperature
applied and not 0.7. OpenAI, Gemini and Anthropic have only the stand-in.

**The Docker image** builds from the same Dockerfile. It starts without the `dev` profile on the database of the base, serves
the web app, and asks for a new password before anything else, as it should with the default one.

## Acceptance criteria

| Criterion | How it is met | Mark |
|---|---|---|
| Boot 4.2 and Spring AI 2.1 at their newest patch, nothing left on 3.5 or 1.1 | 4.2.1 and 2.1.1, compared with Maven Central. The jar holds no library of Boot 3 or Spring AI 1 | Verified |
| All tests pass, none removed or skipped for it | The counts above | Verified |
| A 2.3 database starts with it, and nothing in it changes but new migrations | The comparison above. There is no new migration | Verified |
| A project exported by 2.3 imports, and the export still matches `project.xsd` | The comparison above, `ProjectXmlRoundTripIT`, `ProjectXmlStreamingRoundTripIT` | Verified |
| The API's JSON is the same, and a 2.3 command line and MCP client still work | `ApiJsonContractIT` passes on the base and here. The comparison above | Verified. The MCP client was a test program |
| Sign-in, API tokens and the OAuth flow of MCP clients work as before | The comparison above, `McpStreamableHttpIT`, `PublicClientRefreshTokenIT` | Verified |
| Each AI profile makes a review with a stand-in model | `AiProfilesStandInTest`, `CliProviderReviewIT` | Verified |
| One AI profile is tried with a real model | `ai-ollama` with `gemma4:26b`: 6 reviews and a document import, above | Verified |
| If the Jackson 2 bridge is used, a ticket says when it goes | It isn't used | Verified |

## Out of scope

- New features of the new versions.
- Java above 17.
- Taking one element off a `@ManyToAny` collection whose tag or annotation is on other elements too. `UnassignTag` and
  `ConvertStepToScenario` answer 500 then, and nothing is changed. The review found it, and the base does the same.
- `website/guide/`, the release plan and the version number.

## Risks

- **The base URL of the OpenAI client.** Spring AI 2 uses OpenAI's own SDK, which may add a different path to
  `REQUEL_AI_BASE_URL`. A wrong path breaks every provider but Anthropic, and no existing test makes the HTTP call.
- **The `@Any` mappings** of annotations and tags, and the code that adds to them at startup.
- **OAuth clients and tokens stored by 2.3.** They are JSON in the database, written by Jackson 2.
