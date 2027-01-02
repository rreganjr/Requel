# #705 Move to Spring Boot 4.2 and Spring AI 2.1: review

- **Reviewed:** `ecd0c03e`, plus the uncommitted change to the plan, on top of `release/2.4` at `549ae62d`
- **By:** Claude Opus 5.6, 2027-01-02
- **Result:** ready. Findings 2 to 7 are answered in this PR. Finding 1 is old, isn't caused by this change, and needs a
  ticket of its own.

| # | Severity | Finding | Where | Outcome |
|---|---|---|---|---|
| 1 | High, old | Taking a tag off one of several elements answers 500 and the tag stays. So does converting a step whose note is also on another element | `UnassignTagCommandImpl.java:69`, `AssignTagCommandImpl.java:148`, `ConvertStepToScenarioCommandImpl.java:95` | Old, not caused by this change. Not fixed here: reported to the developer to file. |
| 2 | Medium | A `REQUEL_AI_BASE_URL` that ends in a slash worked in 2.3. Now the request goes to `//v1/chat/completions` | `application.properties:137`, `application-ai-ollama.properties:20`, `application-ai-openai.properties:18` | Fixed in this PR, in the text: `AI_ASSISTANT_SETUP.md` says to leave the slash out. Not taken off in code, because the URL goes straight from the property file to Spring AI |
| 3 | Medium | 2.3 sent a temperature with every AI request, 2.4 sends none. Nothing says so | the same files, `application-ai-gemini.properties`, `application-ai-anthropic.properties` | Fixed in this PR for OpenAI, Ollama and Gemini: 0.7 again, and `AiProfilesStandInTest` checks it. Not possible for Anthropic: the API version that its client now uses refuses a temperature, and Spring AI leaves it out. Plan, decision 10 |
| 4 | Medium | `REQUEL_AI_COMPLETIONS_PATH` is removed in a minor release, and the plan doesn't ask for that decision | `705-spring-boot-4-plan.md:119`, `RELEASE_PROCESS.md:33-34` | Fixed in this PR: decision 11 in the plan, and a warning at startup when the variable is set |
| 5 | Low | A request that runs into the 30 minutes is sent again, up to 4 times in all | `application.properties:133-143`, `application-ai-anthropic.properties:18-23` | Fixed in this PR: `AI_ASSISTANT_SETUP.md` says that the limit is per try |
| 6 | Low | On Kubernetes or Cloud Foundry, 2.3 had the liveness and readiness addresses. Now they answer 404 | `application.properties:168` | Fixed in this PR: `INSTALL.md`, "Monitoring", says how to turn them on. They stay off |
| 7 | Low | The committed plan still says that no real model was tried | `705-spring-boot-4-plan.md` | Fixed in this PR |

## 1. Removing one element from a `@ManyToAny` collection fails (old)

Hibernate can't build the `DELETE` for one row of such a collection: `UnknownParameterException` on
`tag_taggable.taggable_id`, and on `annotation_annotatable.annotatable_id`. Emptying the collection works, which is why the
tests pass: they take the tag off the only element that has it.

Verified through the API, with the same result on `549ae62d` and on this change:

- A tag on two goals, `UnassignTag` for one of them: 500, and both rows are still there.
- A step with a note that is also on a goal, `ConvertStepToScenario`: 500, and nothing is converted. With a note of its own
  it works.

`AssignTag` for a category that allows one tag takes the other tag off in the same way. That one is traced, not run.

Nothing is lost, because the command is rolled back. Smallest fix, in its own ticket: delete the row with a native query, as
`JpaAnnotationRepository` does, and test it with two elements.

## 2. A base URL that ends in a slash

`/v1` is now added in the property file, as text. With `REQUEL_AI_BASE_URL=http://host:11434/`, a server that records the
request got `/v1/chat/completions` from the base and `//v1/chat/completions` from this change (Verified). Gemini and
Anthropic aren't affected. Whether a server refuses the double slash depends on the server, and none was asked (Assumed: most
do). If it does, every review fails after the upgrade.

Smallest fix: one sentence in the "Changed in 2.4" note of `AI_ASSISTANT_SETUP.md`, "without a slash at the end". Better:
take the slash off where the value is read.

## 3. The temperature

With the property files that ship, the base sent `temperature` 0.7 for OpenAI, Ollama and Gemini, and 0.8 for Anthropic.
Those were the defaults of Spring AI 1. This change sends none, so the provider's own default applies (Verified with the
recording server). Reviews can therefore vary more, or less, than in 2.3. Some newer models refuse a temperature, so sending
none may well be the right choice. It should be a choice, though: the PR text says the AI settings stay "with two exceptions".

Smallest fix: a decision in the plan and a line in the "Changed in 2.4" note. To keep what 2.3 did for the OpenAI client:
`spring.ai.openai.chat.temperature=0.7`.

## 4. A removed property in a minor release

`RELEASE_PROCESS.md` puts removed properties in a major release. Spring AI 2 has nothing to replace this one with, so it
can't be kept. An installation that set it gets no message at startup, and its requests go to another path. The guide says so,
but the plan lists it only under what the guides changed, and not as a decision.

Smallest fix: make it a decision in the plan. A warning at startup when the variable is set would be a few lines more.

## 5. 30 minutes, four times

The new clients retry a timeout. With a limit of 1 second and one retry, the recording server got two requests (Verified). With
the values that ship, a model that never answers holds the run for up to 2 hours, and a provider may bill each request. 2.3
had no limit at all, so this is no worse. The guide should say that the limit is per attempt.

## 6. The probes

Spring Boot 3.5 turns both addresses on by itself on Kubernetes and Cloud Foundry (Traced in `ProbesCondition`). The explicit
`false` turns them off there too, and a probe that gets a 404 restarts the container. No guide mentions either platform.
Smallest fix: name `MANAGEMENT_ENDPOINT_HEALTH_PROBES_ENABLED=true` in the "Changed in 2.4" note.

## Decision 9, `AnyCollectionPersister`

It is right, and nothing smaller does the same: Hibernate 7.4 has no setting for it (Traced). Compared on H2 and on MySQL 8.4,
against the base:

- **The same result:** load, an empty collection, two collections in one session, elements that are loaded already or are
  proxies, sorting, refresh, a second load, add, clear, merge of a detached entity, `join fetch`, and removing the owner.
- **Fails on both:** removing one element (finding 1), and a row whose target is gone (`EntityNotFoundException`).
- **Fails only here, and only on H2:** `find` with `PESSIMISTIC_WRITE` on an annotation. The main code locks no annotation, and
  MySQL is fine.

**The number of statements doesn't grow with the project.** The sample project, with 265 annotations and 331 links:

| | Base | This change |
|---|---|---|
| Open issues | 60 | 63 |
| Traceability | 64 | 67 |
| Export | 673 | 676 |
| Search | 43 | 46 |
| Everything that the annotations are on | 290 | 291 |
| Delete the project | 619 | 624 |

Lists of goals, stories, actors, scenarios, use cases and terms take the same number. The delete leaves no annotation and no link
behind. The plan gives no such numbers, and could take these.

## Acceptance criteria

| Criterion | Covered by | Checked here |
|---|---|---|
| Boot 4.2 and Spring AI 2.1, nothing left on 3.5 or 1.1 | The poms | Traced |
| All tests pass, none removed or skipped for it | The reports: 3798 tests, 0 failed, 30 skipped. Base: 3764 and 30 | Verified: counted from the reports. No test method is gone, 14 are new, no assertion is weaker |
| A 2.3 database starts with it | The author's comparison on MySQL 8.4 | Traced. No migration is edited (Verified) |
| A project exported by 2.3 imports | `ProjectXmlRoundTripIT`, `ProjectXmlStreamingRoundTripIT`, the author's comparison | Traced. The import of the sample project ran here |
| The API's JSON is the same, and a 2.3 command line and MCP client still work | `ApiJsonContractIT`, the author's comparison | Traced. 20 reads of the sample project have the same status and size on both |
| Sign-in, API tokens and OAuth work as before | `McpStreamableHttpIT`, `PublicClientRefreshTokenIT`, the author's comparison | Traced, and 16 addresses without a sign-in compared (below) |
| Each AI profile with a stand-in | `AiProfilesStandInTest`, `CliProviderReviewIT` | Traced |
| One AI profile with a real model | `ai-ollama` with `gemma4:26b` | Traced. The plan and the PR text say plainly that OpenAI, Gemini and Anthropic have only the stand-in |
| A ticket for the Jackson 2 bridge, if used | It isn't used | Traced |

## What was checked

**Verified**

- The comparisons above, on both versions.
- **Without a sign-in,** 16 addresses answer the same `GET` and `POST` on both: the OAuth and resource metadata, client
  registration, `/userinfo`, the Actuator, and the API with a double slash, a slash at the end and capitals. The metadata
  differs only in the device flow, as the plan says.
- **Old setting names still work:** `spring.ai.openai.chat.options.*` and the Anthropic one, and
  `server.forward-headers-strategy=native`, which `INSTALL.md` names. Spring Boot removes that last one in 4.4.
- **Connector/J 26:** the defaults for TLS, `allowPublicKeyRetrieval` and the time zone are those of 8.4.0. Only the default
  authentication plugin changed.

**Traced**

- Every filter chain: no change apart from classes that moved. The project has no method security.
- Every mapper that is made by hand has Jackson 2's defaults. This review also said that no `catch` misses Jackson 3's
  exception. That was wrong: the author found one (see "Third look").
- A lock wait and a deadlock are told apart correctly for MySQL's errors 1205 and 1213.
- The diff, the commit message and the PR text hold no secret and nothing private, and no check is silenced.

**Not checked**

- A real provider, an MCP client that people use, and Kubernetes.
- Playwright: CI was still running.
- A project larger than the sample.
- `insertNew` with an entity that links to a detached one, beyond what the import tests do.

## Third look

The uncommitted change on top of `a509e02d`, which answers the red `codecov/patch`: 35 tests, one corrected `catch`, and eight
`catch` blocks removed. Claude Opus 5.6, 2027-01-02. **Result: ready,** if the full `mvn clean verify` and Codecov pass. Both were
still to come.

| # | Severity | Finding | Where | Outcome |
|---|---|---|---|---|
| 8 | Low | The plan says that context that can't be written "would have stopped the review, where 2.3 went on". With a real client it stops in both: the same context goes into the prompt, and there nothing catches it | `705-spring-boot-4-plan.md`, the row on `valueToTree()` | Fixed: the row, the commit message and the PR text say so |
| 9 | Low | `everyAnyCollectionDescribesTheSetItHolds` tests three methods that only pass a call on, and that Hibernate never calls. It runs lines, and its comment says so | `AnnotationAnyMappingTest` | Stays. The line is part of the interface that the class has to implement |

**The eight `catch` blocks.** None is missed. Every value is made of strings, numbers, flags, and lists and maps of them, or is a
JSON tree that was built just before (Traced). Nothing above them acts on the exception that they threw. Jackson 3.1.9 writes text
with half a surrogate pair, `NaN` and extreme dates without an error (Verified). It refuses more than 500 levels, and it refuses to
read them too, so what was read can be written.

**`packText()`.** `JacksonException` alone is enough. `valueToTree()` wraps what a getter, a map key or an element of a list
throws. An `IllegalArgumentException` still comes out bare in two cases: a date pattern that isn't valid, and a value that fails
while it is itself the root (both Verified with 3.1.9). The context has neither: it is records and lists of plain values.

**The tests.** 34 of the 35 check something that a caller sees: a message, a cause, an exit text, or that nothing was stored. None
reads the clock or waits. The 16 unit test classes ran three times in a random order, with no failure that comes from the order.
Two were tried against broken code and fail as they should: the review with the old `catch`, and the stateless insert with a broken
`wrap()`. Both used a class path of my own and not the Maven build.

**Silenced checks:** none. No exclusion, no threshold, no skipped test, and no change to the coverage settings.

**Not checked:** the coverage figure in the plan.
