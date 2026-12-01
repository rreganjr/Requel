# #508 — MCP prompts and resources

https://github.com/rreganjr/Requel/issues/508

Branch `508-mcp-prompts-resources` from `release/2.2`, PR to `release/2.2`. Size 2, as the
release plan has it. The SDK supports everything this needs, and the reads behind it already
exist.

## Summary

Requel's MCP server gains three **prompts** that clients show as slash commands:
`review-project`, `ingest-document` and `emit-ticket`. It also gains **resources** a client can
attach to a conversation: a project's content, glossary, open issues and any report (Gherkin,
ReqIF, ticket, HTML). Each prompt is instructions naming the tools to use. Each resource returns
the same data as its matching tool, through the same read path, so the same access checks, rate
limit and audit apply.

Review against the tree:

- **Spring AI 1.1.7's SDK (0.18.2) supports it all.** It has prompt, resource and
  resource-template specifications, and the auto-configuration picks them up as beans. The
  `prompt` and `resource` capabilities are on by default. The issue's "one resource per project"
  fallback isn't needed.
- **`resources/list` is one global registry,** the same for every caller. A per-caller list of
  readable projects can't be built on it (decision 4).
- **#496 changed `emit-ticket`.** The `runReport` read now runs `ticket-markdown`, so the prompt
  can tell the model to fetch the ticket instead of describing how to build one.
- **The write tools are opt-in** (`requel.gateway.write.enabled`). `ingest-document` names them,
  so it is listed only when they are on (decision 2).
- The tool names in the issue match the tree: `getProjectContent`, `getOpenIssues`,
  `draftAnnotation`, `upsertGoalFromRequirement` and `runCommand` with `UpsertFromSource`. The
  glossary tool is `getGlossary`, not `getGlossaryTerms`.

## Locked decisions

1. **Three prompts,** text bundled in the module under `mcp/prompts/<name>.md`, so the text ships
   and versions with the tools it names. Placeholders are `{{projectName}}` and `{{sourceTitle}}`.
   - `review-project` (`projectName`): read `getProjectContent` and `getOpenIssues`. Look for
     problems the assistants don't catch: gaps, contradictions, untestable wording, actors with no
     goals. Raise each with `draftAnnotation`, never by editing the requirement.
   - `ingest-document` (`projectName`, `sourceTitle`): read the document the user provides,
     record it as the source, and turn each requirement into an entity with
     `upsertGoalFromRequirement`, or `runCommand` with `UpsertFromSource` for other types. Report
     CONFLICT and AMBIGUOUS results instead of overwriting (#272).
   - `emit-ticket` (`projectName`): fetch the ticket with `runReport` (`ticket-markdown`), read
     `getOpenIssues`, and draft the narrative half (problem statement, blocking check, open
     questions) above it.
2. **`ingest-document` is listed only when the write tools are on.** Otherwise it would name tools
   the client doesn't have.
3. **Four resource templates,** each read through `McpReadService.callTool`, so it gets the tool's
   access check, rate limit and data:

   | URI template | Same as |
   | --- | --- |
   | `requel://projects/{projectName}/content` | `getProjectContent` |
   | `requel://projects/{projectName}/glossary` | `getGlossary` |
   | `requel://projects/{projectName}/open-issues` | `getOpenIssues` |
   | `requel://projects/{projectName}/reports/{generator}` | `runReport`, no parameters |

   - The first three return `application/json`. A report returns its own text and media type
     (`text/x-gherkin`, `application/reqif+xml`, `text/markdown`, `text/html`).
   - `{projectName}` and `{generator}` are percent-encoded in the URI, so a name with spaces
     works.
   - The fourth is added in review: #496 and #512 made every report available as text.
4. **A projects index, `requel://projects`.** It is one concrete resource, so attach menus that
   only show `resources/list` (Claude Desktop among them) have something to offer. Reading it
   returns the projects the caller can read (`listProjects`, filtered as that tool is). Each entry
   lists the project's content, glossary and open-issues URIs, plus a report URI for each
   built-in generator (`gherkin`, `reqif`, `ticket-markdown`, `project-html`). The gateway has no
   read that lists a project's generators. A project's own generators are still reachable by id or
   name through the template. There is no global list of every project, which would show project
   names to callers who can't read them.
5. **Audit.** `McpCallAuditor` gains `recordCall(method, name, …)`, and `recordToolCall` becomes a
   call to it. `prompts/get` is recorded with the prompt name and `resources/read` with the URI.
   The audit table's method column already holds the JSON-RPC method.
6. **Rate limit.** Resource reads go through `callTool`, so the limiter applies to them as it does
   to tools. Prompt fetches only fill in a template, so they are not limited.
7. **Errors.**
   - An unknown URI or prompt, or a missing argument, is an invalid-params error naming it.
   - A project the caller can't read is refused by the read itself: the same 403/404 as the tool.
   - The SDK turns the exception into a JSON-RPC error.
8. **One PR.**

## Steps

1. `McpCallAuditor.recordCall(method, name, ok, errorCode, errorSummary, startNanos)`;
   `recordToolCall` delegates to it.
2. `McpPromptService` (new):
   - the prompt catalog (name, description, arguments), with `ingest-document` only when
     `McpWriteService` has tools;
   - `get(name, arguments)` loads the bundled text and fills it in, refusing a missing argument.
3. `McpResourceService` (new):
   - the four templates, the index resource and URI parsing;
   - `read(uri)` maps the URI to a `callTool` call and returns the text and MIME type;
   - the index is built from `listProjects` and `BuiltinReportGenerators.ALL`'s keys.
4. `RequelMcpServerConfig`: `List<SyncPromptSpecification>`, `List<SyncResourceTemplateSpecification>`
   and `List<SyncResourceSpecification>` beans. Each handler wraps its service call with the
   audit.
5. Prompt texts: `modules/mcp-server/src/main/resources/mcp/prompts/{review-project,ingest-document,emit-ticket}.md`.
6. Docs:
   - `doc/guides/INSTALL.md` ("Connect the CLI or an AI client"): a short note on the prompts and
     resources;
   - the website integrations page's MCP paragraph;
   - `doc/guides/VS_CODE_MCP.md` if it lists what the server offers.

## Test plan

- **`McpPromptServiceTest`:** the list has three prompts with writes on and two with writes off.
  `get` fills in the project and source title and names the tools. A missing argument, or a prompt
  that isn't there, is refused.
- **`McpResourceServiceTest`** (stub gateway, as `McpReadServiceTest` uses):
  - each template's read returns the same text as the matching tool;
  - a report returns its media type;
  - a percent-encoded project name is decoded;
  - an unknown path is refused;
  - the index lists the stub's projects with their URIs.
- **`McpPromptsResourcesIT`** (requel-app, in-process, like `McpCallAuditIT`; no HTTP test of
  the MCP endpoint exists to extend):
  - the running `McpSyncServer` lists the prompts, the four templates and the index, and
    advertises both capabilities;
  - a prompt fetched through its registered spec names the project;
  - each resource read through its spec returns the project's data, and the index lists it;
  - a project the caller can't read is refused, and missing from that caller's index;
  - audit rows for `prompts/get` and `resources/read`, an error row for the refusal.
- **Manual (Ron):** connect Claude Code or the MCP Inspector, run `/review-project` and attach a
  resource.

## Out of scope

- Completions for prompt arguments (project-name autocomplete). The SDK supports them; that is a
  follow-up if wanted.
- Resource subscriptions and change notifications.
- Prompts for Gherkin or ReqIF. `runReport` and the report resource cover them.

## Risks

- **Clients differ in what they show.** Claude Code shows prompts as slash commands. Desktop
  attach menus vary. The index resource is the fallback for clients that don't show templates.
- **Content size.** A large project's content resource is as big as `getProjectContent`'s result.
  The tool's own size limit (`ProjectContentTooLargeException`) applies, because it is the same
  read.

## Acceptance criteria → where

| AC | Where |
| --- | --- |
| `prompts/list` has the three, with arguments; `prompts/get` names the project and tools | `McpPromptServiceTest`, IT |
| Templates listed; `resources/read` on each matches its tool | `McpResourceServiceTest`, IT |
| A project the caller can't read is refused | IT |
| Prompt and resource calls are audited | IT (audit rows) |
| Verified once with an MCP client | manual, Ron |
