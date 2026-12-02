# #555 — MCP tool calls over HTTP leak a database connection (hotfix 2.1.1)

https://github.com/rreganjr/Requel/issues/555

Branch `555-mcp-connection-leak` from `master`, PR to `master`. Hotfix on milestone `v2.1.1`,
which ships with #493 and #548. Size 1.

## Summary

Found by #509's trial on `release/2.2`. Since #98 moved the MCP server to Streamable HTTP,
every tool call over HTTP leaks a pooled database connection. On the default pool of 10, the
11th call is a 401, and so is every request after it, logins included, until the server
restarts.

## Cause

- The Streamable HTTP transport answers a request over SSE, which completes on an ASYNC servlet
  dispatch.
- The token filters (`JwtAuthenticationFilter`, the OAuth bearer filter) run once per request,
  so the async dispatch carries no authentication.
- The MCP security chain authorizes every dispatch type with `anyRequest().authenticated()`, so
  it refuses the async dispatch.
- The refusal throws before the request's open `EntityManager` is closed, so its connection
  never goes back to the pool.

The `/api/**` chain is not affected: its event stream left nothing behind after 12 opened and
dropped streams.

## Locked decisions

1. **The fix:** the MCP chain permits ASYNC and ERROR dispatches before
   `anyRequest().authenticated()`. The original request was authorized; an async dispatch only
   writes its result. This is Spring Security's documented pattern for async responses.
2. **The test:** `McpStreamableHttpIT` drives the MCP endpoint through MockMvc with a login
   token: initialize, then 12 tool calls, each completed with `asyncDispatch` through the
   filter chain. It fails without the fix ("response is already committed").
3. **The version bump rides here.** This is the last 2.1.1 fix:
   - `./scripts/set-version.sh 2.1.1`;
   - the user-facing docs: `README.md`, `INSTALL.md`, `DOCKER_HUB.md` (tag table gains a 2.1.0
     row), `website/index.html` and `website/guide/integrations.html`.
4. **Forward merge.** After the tag, `master` is merged into `release/2.2`. `release/2.2` has the
   same `McpResourceServerConfig.java` as `master`, so the fix merges cleanly.

## Test plan

- `McpStreamableHttpIT`, `McpCallAuditIT` and `McpToolCatalogLockstepIT`.
- `mvn clean verify`.
- Live check: the 2.1.1 jar on MySQL with a personal access token, 25 tool calls in a row over
  HTTP: all 200, and no async authentication errors in the log.

## Acceptance criteria → where

| AC | Where |
| --- | --- |
| `McpStreamableHttpIT` passes on `master` | the IT |
| 25 tool calls in a row over HTTP all return 200 | live check |
| Requel 2.1.1 is tagged and its artifacts built | the tag after merge (`RELEASE_PROCESS.md`, "Hotfixes") |
