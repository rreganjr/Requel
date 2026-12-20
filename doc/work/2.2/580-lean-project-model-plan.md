# #580 Modeling: lean project model read for agents over MCP — plan

https://github.com/rreganjr/Requel/issues/580

## Summary

A compact read of a project for agents that build models from it, `getProjectModel` on MCP,
REST and the gateway: every entity with its id, key, name, text and tags, and its relations by
key and name, steps with their roles, and no annotations. Plus stricter argument checking: every
MCP tool rejects an argument its schema doesn't have, naming it and listing the valid ones,
instead of failing deep inside with a `NullPointerException`.

Size 3. From the #383 spike (`doc/work/2.2/383-modeling-languages-research.md`, Spike 1 step 1
and "Found along the way").

## Locked decisions

### At review (Ron)

- **Each entity keeps its own id** beside its key, so an agent can call the write tools (which
  take ids) without a lookup. **Relations are key and name**, never ids.
- **Large projects:** an optional `entityTypes` filter, and the same character cap as
  `getProjectContent` (`requel.gateway.content.max-characters`, 400,000). Over the cap the read
  is refused with each type's size and a hint to filter, the way `getProjectContent` refuses.
- **The AC's project** is rebuilt in an IT: a project with the Web Application domain answered
  as in the spike (our own developers, a managed platform, email and password, hosted checkout).
- **Size AC: under half, not a quarter.** The spike's 144,097 characters were mostly the old NLP
  parse notes ("Phrase Structure", "Syntax Dependencies"), which today's assistants no longer
  write. Rebuilt fresh, the spike project's content is about 19.6k characters and the model 7.4k
  (38%); what is left is real text and step lists. The IT asserts under half and says why.
- **An unknown argument is a tool error, not a JSON-RPC error.** The AC asks for JSON-RPC invalid
  params (`-32602`), but the current MCP spec (SEP-1303, in the 2025-11-25 revision) moved
  argument validation to tool execution errors (`isError: true` with the message) so the model
  can read the message and correct its call, and Spring AI already returns every tool exception
  that way. Requel follows the spec; the message names the argument and lists the valid ones.

### The read (my calls)

```json
{
  "project": { "name": "Web Shop Spike", "text": "...", "tags": [] },
  "characters": 21034,
  "maxCharacters": 400000,
  "goals": [
    { "id": 12, "key": "GO-7Q2K9M", "name": "...", "text": "...", "tags": ["constraint"],
      "relations": [ { "type": "CONFLICTS", "key": "GO-1TN8VE", "name": "..." } ] }
  ],
  "actors":    [ { "id", "key", "name", "text", "tags", "goals": [ {key, name} ] } ],
  "stories":   [ { ..., "storyType", "goals", "actors", "scenarios": [ {key, name} ] } ],
  "useCases":  [ { ..., "primaryActor": {key, name}, "primaryScenario": {key, name},
                   "additionalScenarios", "goals", "actors", "stories" } ],
  "scenarios": [ { ..., "scenarioType",
                   "steps": [ { "key", "name", "role": "SYSTEM", "actor": {key, name} | null,
                                "reads": "the system sends the order total",
                                "scenario": {key, name} | absent } ] } ],
  "glossary":  [ { "id", "key", "name", "text", "tags", "canonicalTerm": {key, name} | null } ]
}
```

- **A reference** is `{ "key": ..., "name": ... }`; an entity with no key (an old step) gives
  `key: null` and its name. Every related entity is named, which is the AC.
- **Steps live inside their scenario**, in order; a sub-scenario used as a step is a reference
  with `"scenario"` set, not repeated. `reads` is the step as it reads with its role filled in
  (#468's display name), given for a PRIMARY_ACTOR step only: a NAMED step carries its actor, a
  SYSTEM step reads "the system", and a step with no role reads as its name.
- **Nulls and empty lists are left out** of the JSON (`@JsonInclude(NON_EMPTY)`).
- **Left out** on purpose: versions, annotations (the NLP parse notes and issues; `getOpenIssues`
  and `getAnnotations` still have them), stakeholders (people, not model), and the standalone
  step list.
- **Order:** each list in creation order (id), as `getProjectContent`.
- `entityTypes`: a comma-separated subset of `goals, actors, stories, useCases, scenarios,
  glossary`, any case; an unknown one is invalid params naming it. Absent: all.
- **REST:** `GET /api/gateway/query/projects/{name}/model?entityTypes=...` beside `/content`,
  Project[Read], same DTO.
- **Gateway:** `QueryGateway.getProjectModel(projectName, entityTypes)`, the REST client and the
  MCP tool. CLI: out of scope (`requel` has `content`; a `model` command can follow if wanted).

### Unknown arguments (my calls)

- One check at the top of `McpReadService.callTool`, before dispatch: the tool's input schema
  (read and write tools alike) lists its properties; any argument not among them is rejected with
  `McpInvalidParamsException`, which reaches the client as a tool result with `isError: true`:
  `Unknown argument "annotatableEntityType" for EditIssue. Valid arguments: entityId, entityType, ...`
  (unknown and valid names each sorted).
- An unknown tool name keeps its current method-not-found error.
- Resources and prompts are out of scope (the ticket says tools).

## Step-by-step

1. `ProjectModelDto` and its records in `service-api`; `ProjectModelQueryService` in
   `service-impl` beside `ProjectContentQueryService`, sharing its cap and key helper.
2. REST endpoint, gateway method, REST client, MCP tool descriptor and dispatch.
3. Unknown-argument check in `McpReadService.callTool`.
4. Tests, then docs (`doc/guides` MCP tool list, the guide's integrations page).

## Test plan

- `ProjectModelIT` (requel-app):
  - the Web Shop Spike rebuild (in `WebApplicationDomainIT`, which has the domain helpers):
    `getProjectModel`'s JSON is under half of `getProjectContent`'s (see the size decision), and
    every relation and step actor resolves to a named entity in the read (the AC);
  - relations by key and name, no ids anywhere but the entity's own `id`;
  - steps in order with role and `reads`, a sub-scenario as a reference;
  - `entityTypes` filters, an unknown type is refused naming it; over the cap it refuses with
    sizes;
  - Project[Read] enforced over REST.
- `McpUnknownArgumentsTest` (mcp-server, lockstep over the whole catalog): for every tool, a call
  with an extra argument `notAnArgument` fails with invalid params naming it and listing the
  tool's properties; a call with only known arguments never fails on that check.
- `RequelMcpEndToEndIT`: `EditIssue` with `annotatableEntityType`, through the live Spring AI tool
  callback, fails with the message naming it (Spring AI turns it into an `isError` result).
- Gateway/REST client and MCP descriptor tests that enumerate tools pick up the new one.

## Out of scope

- A CLI `model` command.
- Unknown arguments on resources and prompts.
- Changing `getProjectContent`.

## Risks

- A tool whose dispatch reads an argument its schema doesn't declare would start failing; the
  lockstep test calls every tool with exactly its declared arguments' names to catch that.

## AC mapping

| AC | Covered by |
| --- | --- |
| Under a quarter of `getProjectContent` (under half, see above), names every related entity | `WebApplicationDomainIT` |
| Unknown argument → an error naming it, every tool (an `isError` result, see above) | `McpUnknownArgumentsTest`, `RequelMcpEndToEndIT` |
