# Installing and running Requel 2.0

Requel is one Spring Boot application with a MySQL database. You can run it three ways:

- **Docker Compose** (recommended): Requel and MySQL together, one command.
- **Docker** without Compose: the same two containers, started by hand.
- **The jar**: Requel on Java, pointed at a MySQL you already run.

Whichever you pick, read [Before you expose it](#before-you-expose-it) before anyone else can
reach the server.

## Requirements

- Docker with Compose v2, **or** Java 17 and MySQL 8.4.
- About 3 GB of memory for Requel (the compose file gives the JVM a 2 GB heap) plus MySQL.
- The first start on an empty database loads the dictionary, which takes a few minutes. The
  web port opens when it is done.
- About 2 GB of free disk for the database. Run MySQL without its binary log
  (`--disable-log-bin`), as the compose files do: with it on, the dictionary load writes
  gigabytes of binlog, and a full disk stops MySQL with "Disk is full writing ... binlog". If
  that happens, `docker system df` shows what is using the space; free it, then
  `docker compose down --volumes` and start again.

## Docker Compose

1. Download the compose file for the release into an empty directory:

   ```bash
   mkdir requel && cd requel
   curl -fsSLO https://raw.githubusercontent.com/rreganjr/Requel/v2.3.0/docker-compose.yml
   ```

2. Create the secret Requel signs login tokens with. Keep this file: a new secret logs
   everyone out.

   ```bash
   echo "REQUEL_JWT_SECRET=$(openssl rand -base64 48)" > .env
   ```

3. Start it and wait for the first start to finish:

   ```bash
   docker compose up -d
   docker compose logs -f web     # Ctrl-C once "Started Application" appears
   ```

4. Open http://localhost:8080/ and log in as **admin** with password **admin**. Requel sends you
   straight to **Change your password**, and nothing else works until you have. API tokens, MCP
   clients and `requel login --oauth` are refused for that account in the meantime. Requel
   checks this at every startup: while the admin password is still `admin`, the next sign-in has
   to change it (`requel.admin.force-password-change=false` turns the check off; the `dev`
   profile does). `admin` is the only account you can sign in with until you add more.

MySQL is published on host port 3307 if you need to reach it directly. `docker compose down`
stops both containers and keeps the data; `docker compose down --volumes` deletes it.

To try the AI review with a local model and no API key, use `docker-compose.local-ai.yml` the
same way; see [AI assistant setup](AI_ASSISTANT_SETUP.md#4-run-a-local-ai-model-in-docker-no-api-key).

## Docker without Compose

```bash
docker network create requel-net

docker run -d --name requel-db --network requel-net \
  -e MYSQL_ROOT_PASSWORD=change-me -e MYSQL_DATABASE=requel \
  -v requel-db:/var/lib/mysql mysql:8.4 --disable-log-bin

docker run -d --name requel --network requel-net -p 8080:8080 --restart unless-stopped \
  -e "SPRING_DATASOURCE_URL=jdbc:mysql://requel-db:3306/requel?allowPublicKeyRetrieval=true&useSSL=false&serverTimezone=UTC" \
  -e SPRING_DATASOURCE_USERNAME=root \
  -e SPRING_DATASOURCE_PASSWORD=change-me \
  -e "REQUEL_JWT_SECRET=$(openssl rand -base64 48)" \
  -e "_JAVA_OPTIONS=-Xmx2g" \
  rreganjr/requel:2.3.0
```

MySQL takes a few seconds to accept connections on first start. If Requel starts before it does,
it exits ("Communications link failure"), and `--restart unless-stopped` brings it back until
the database is ready.

Generate the secret once and reuse it when you recreate the container. Then follow steps 3 and
4 above (`docker logs -f requel`).

## The jar

1. Download `requel-app-2.3.0.jar` from the
   [2.3.0 release](https://github.com/rreganjr/Requel/releases/tag/v2.3.0).
2. Create an empty database and a user for it in your MySQL 8.4:

   ```sql
   CREATE DATABASE requel CHARACTER SET utf8mb4;
   CREATE USER 'requel'@'%' IDENTIFIED BY 'change-me';
   GRANT ALL ON requel.* TO 'requel'@'%';
   ```

3. Run it (macOS and Linux; on Windows set the same variables with `set` or `$env:`):

   ```bash
   export SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3306/requel?allowPublicKeyRetrieval=true&useSSL=false&serverTimezone=UTC'
   export SPRING_DATASOURCE_USERNAME=requel
   export SPRING_DATASOURCE_PASSWORD=change-me
   export REQUEL_JWT_SECRET='<the output of: openssl rand -base64 48>'
   java -Xmx2g -jar requel-app-2.3.0.jar
   ```

4. Wait for `Started Application`, then log in as in step 4 of the Compose section.

Every setting can also be passed as a `--name=value` argument (`--server.port=8081`). Don't
add `--spring.profiles.active=dev`: it is for developing Requel and opens unauthenticated
reset endpoints.

## Upgrading

**Back up the database first** (`mysqldump --single-transaction requel > requel-backup.sql`).

- **From 2.0.x, 2.1.x or 2.2.x:** replace the image or jar and start it. Flyway applies the new
  migrations. Upgrading from 2.0.2 or earlier signs everyone out once; sign in again.
  A project started from a domain that has since been updated (2.3 ships Web Application
  version 4) offers the update from its overview: **Add a domain** in Project tools.
- **The `project` user:** before 2.3, every install also came with a user called `project`, whose
  password was `project` too. A new install doesn't have it any more. An upgraded one keeps it.
  If it still has that password, it has to change it at the next sign-in, and its API tokens are
  refused until then. If nobody uses it, sign in as `admin` and give it a password nobody knows.
- **Permissions:** an upgrade to 2.2 or earlier gave you the permissions that were new in it, such as the ones for
  the Model page, in only one of your projects. The first start of 2.3 adds them in the others.
- **From 1.2:** start 2.3 on the same database (MySQL 8.4). 1.2 already has Flyway history,
  so 2.3 migrates it in place on first start; logins and projects carry over.
- **From 1.0.1, 1.0.2 or 1.1.0:** these databases have no Flyway history, so Requel won't
  touch one unless you ask it to upgrade it in place:
  1. Back it up (above).
  2. **1.0.x only:** 1.0.x runs on MySQL 5.x, Requel 2 on 8.4. Load the backup into a new
     MySQL 8.4 database (`mysql requel < requel-backup.sql`) and point Requel at that one.
  3. Start Requel once with `REQUEL_UPGRADE_FROM_1X=true` (or
     `--requel.upgrade.from-1x=true`). It checks the schema is exactly what that release
     created, converts it (tables to utf8mb4, column types, index names, id columns) and fills
     in what the old release didn't store, then applies the 2.x migrations. On a full install the
     conversion rewrites the dictionary tables and can take several minutes; watch the log.
  4. Remove the setting; it does nothing on a database that has Flyway history.

  Users keep their passwords, and `admin` still on `admin` must change it at its next sign-in.
  A database that doesn't match one of those releases exactly (edited by hand, or made by a
  modified build) is refused with the first difference, and nothing is changed. Move its
  projects by XML instead:
  1. In the old version, open each project and use **Export** to save its XML.
  2. Start Requel on a new, empty database as above.
  3. Sign in as `admin` and import each file (**Projects → Import**). The project keeps its
     name. Users named in the project (stakeholders, authors) are created from the file with
     their old logins, which only an administrator's import restores. Create any other accounts
     again.

## Back up or move a project's baselines

A project's XML export holds the project as it is now, not its baselines. **Baseline history →
Export history** saves every baseline, with its name, reason, date and who took it, in one zip file.
To move a project to another server:

1. Export the project, and export its baseline history.
2. On the other server, import the project's XML.
3. Open the new project's **Baseline history** page and choose **Import history**.

Importing the same file again adds nothing: a baseline the project already has is skipped. The
project itself never changes. A few things to know:

- A file exported from a project with another name is imported only after you confirm it.
- Who took a baseline is kept as a username. No accounts are created.
- An imported baseline is marked **Imported**, because its content came from a file and not from this
  server. Import files only from people you trust to change the project.
- Imported automatic baselines count toward the number a project keeps
  (`requel.baselines.auto.keep`, 30), so the next automatic baseline removes the oldest beyond it.
  Give a baseline a name to keep it.
- When you restore an imported baseline over its project, each item keeps its creator only if that
  user is one of the stakeholders in the baseline, and any AI definitions you restore start switched
  off.
- An import takes a file of up to 100 MB, and an export has no limit. If a project's history grows
  past that, raise the settings listed under `REQUEL_BASELINES_IMPORT_MAX_BYTES`
  [below](#configuration-reference).
- Restoring an imported baseline as a new project is only possible in the app, not through the CLI or
  an MCP client.

`requel-cli` does both, so a scheduled job can keep a copy outside the database:

```bash
java -jar requel-cli-2.3.0.jar baselines export "My Project" my-project-baselines.zip
java -jar requel-cli-2.3.0.jar baselines import "My Project" my-project-baselines.zip
```

The export replaces the file only when all of it has arrived. The import needs edit access to the
project, and the write gateway, which is on unless `REQUEL_GATEWAY_WRITE_ENABLED=false`.
`--other-project` confirms a file from a project with another name.

## Connect the CLI or an AI client

Three ways in, simplest first. All of them act as a Requel user, with that user's permissions.

**A personal access token (PAT).** Works for `requel-cli`, any MCP client and scripts. Sign in,
open **Settings** from the account menu (top right), and create one under **Personal Access
Tokens**; it starts with `reqpat_` and is shown once. The built-in admin can do this on a new
install; other users need the *manage API tokens* permission, which an admin grants on their user
page.

```bash
java -jar requel-cli-2.3.0.jar login --token reqpat_...
java -jar requel-cli-2.3.0.jar projects
```

For an MCP client, send it as a bearer token: `Authorization: Bearer reqpat_...` against
`http://<host>:8080/api/mcp`.

**`requel-cli` over OAuth.** `requel-cli login --oauth` opens your browser, you sign in and approve,
and the CLI keeps a refreshable token. The CLI's OAuth client is registered on startup
(`REQUEL_OAUTH_SEED_CLI_CLIENT`, on by default).

**An MCP client over OAuth** (Claude Code, Codex, VS Code). These clients register themselves with
Requel first, and registration is off by default. Turn on one of:

- **Loopback registration**, for a client on the same machine as a Requel started from the jar:
  `REQUEL_OAUTH_DCR_ALLOW_ANONYMOUS_LOOPBACK=true`. It accepts registrations only from 127.0.0.1,
  so it does not help a Docker install: requests from the host reach the container from Docker's
  network, not loopback.
- **Gated registration**, for everything else: `REQUEL_OAUTH_DCR_ENABLED=true` and
  `REQUEL_OAUTH_DCR_REGISTRAR_CLIENT_SECRET=<a random secret>`. The admin then mints a one-time
  registration token for each client. The steps, and the recipes for Claude Code and Codex, are in
  [MCP remote connection](mcp_remote_connection.md).

Either way, registered clients get loopback-only redirects, PKCE, a consent screen and the `mcp`
scope. If a client can't do any of this, give it a PAT.

**What an MCP client gets.** Besides the tools, Requel offers (#508, #509):

- **Prompts**, which clients show as slash commands:
  - `review-project` looks for problems the assistants miss and drafts an issue or note for each;
  - `emit-ticket` drafts a ticket for a coding agent from the ticket export;
  - `ingest-document` turns a document into requirements, recording it as their source;
  - `reverse-engineer-feature` builds a feature's requirements from its code and the issues and
    plans behind it, each linked to where it came from (#509; a worked example is
    `doc/work/2.2/509-reverse-engineer-findings.md`).

  The last two are offered only when the write tools are on.
- **Resources** a client can attach:
  - `requel://projects/{projectName}/content`, `/glossary` and `/open-issues`;
  - `/reports/{generator}`, which takes `gherkin`, `reqif`, `requirements-ears`, `agents-md`,
    `structurizr-dsl`, `design-md`, `tasks-md`, `ticket-markdown`, `project-html` or a generator's
    id or name;
  - `requel://projects`, which lists the projects you can read with these URIs.

  Each resource reads as the matching tool does, with the same permissions.

## Monitoring

Requel serves Spring Boot's Actuator endpoints under `/actuator`:

- `GET /actuator/health` is open to anyone, for load balancers and container health checks. It
  answers `{"status":"UP"}`; a system admin also sees the database and disk details.
- `/actuator/health/liveness` and `/actuator/health/readiness` are off and answer 404. Up to 2.3 they
  were on when Requel ran on Kubernetes or Cloud Foundry. If your probes call them, set
  `MANAGEMENT_ENDPOINT_HEALTH_PROBES_ENABLED=true`, or let the probes call `/actuator/health`.
- `GET /actuator/info` (version, git commit, build time, Java and OS) and `GET /actuator/metrics`
  (JVM memory and GC, request latency, database pool, threads) need a system admin, signed in or
  with an admin PAT as a bearer token.
- Prometheus isn't bundled. To add it, rebuild with the `micrometer-registry-prometheus`
  dependency, add `prometheus` to `management.endpoints.web.exposure.include`, and have Prometheus
  send an admin PAT as a bearer token.

Any signed-in user can see which version a server is running with `requel-cli server-info`, or the
`getServerInfo` MCP tool.

## Configuration reference

Set these as environment variables (shown) or as `--property=value` arguments.

| Setting | Default | What it is |
|---|---|---|
| `SPRING_DATASOURCE_URL` | `jdbc:mysql://localhost:3306/requel?...` | JDBC URL of the database |
| `SPRING_DATASOURCE_USERNAME` / `_PASSWORD` | `root` / `password` | Database login |
| `REQUEL_JWT_SECRET` | none: required | Signs login tokens; at least 32 characters; keep it stable |
| `SERVER_PORT` | `8080` | HTTP port |
| `_JAVA_OPTIONS` | JVM default | Memory, e.g. `-Xmx2g` |
| `REQUEL_AI_*`, `SPRING_PROFILES_ACTIVE=ai-…` | assistant off | AI review provider; see [AI assistant setup](AI_ASSISTANT_SETUP.md) |
| `REQUEL_OAUTH_ISSUER` | derived per request | Public URL when Requel is behind a proxy, for MCP clients; see [MCP remote connection](mcp_remote_connection.md) |
| `REQUEL_OAUTH_SEED_CLI_CLIENT` | `true` | Registers the `requel-cli` OAuth client, for `requel-cli login --oauth` |
| `REQUEL_OAUTH_DCR_ALLOW_ANONYMOUS_LOOPBACK` | `false` | Lets an MCP client on the same machine register itself over OAuth (not under Docker) |
| `REQUEL_OAUTH_DCR_ENABLED` / `_REGISTRAR_CLIENT_SECRET` | `false` / none | Gated OAuth client registration for MCP clients; see [Connect the CLI or an AI client](#connect-the-cli-or-an-ai-client) |
| `SERVER_FORWARD_HEADERS_STRATEGY` | none | Set to `native` behind a reverse proxy, so Requel sees each client's address; see [Sign-in limits](#sign-in-limits) |
| `REQUEL_LOGIN_THROTTLE_*` | see below | The sign-in limits |
| `REQUEL_BASELINES_IMPORT_MAX_BYTES` | 100 MB | The largest baseline history file an import takes. To go higher, raise `SPRING_SERVLET_MULTIPART_MAX_FILE_SIZE` and `_MAX_REQUEST_SIZE` too |
| `REQUEL_PROJECTS_IMPORT_MAX_BYTES` | 10 MB | The largest project XML file an import takes. If you raised `SPRING_SERVLET_MULTIPART_MAX_FILE_SIZE` for this before 2.3, set this too |
| `REQUEL_IMPORT_*` | see the guide | Document import limits and retention; see [Document import](AI_ASSISTANT_SETUP.md#11d-document-import-requirements-from-a-document) |

### Sign-in limits

Requel limits failed sign-in attempts, through the app, the CLI and the OAuth sign-in page an MCP
client opens, and wrong current passwords on a password change. Failures are counted over a
sliding 15 minutes:

| Counted by | Setting | Default | Then |
|---|---|---|---|
| username and client address | `REQUEL_LOGIN_THROTTLE_PER_PAIR` | 5 | the wait doubles with each further failure (1 s, 2 s, 4 s ...), at most 15 minutes |
| client address, any username | `REQUEL_LOGIN_THROTTLE_PER_SOURCE` | 50 | 15 minutes |
| username, any address | `REQUEL_LOGIN_THROTTLE_PER_USERNAME` | 50 | the wait doubles, at most 15 minutes |

The window and the longest wait are `REQUEL_LOGIN_THROTTLE_WINDOW` and
`REQUEL_LOGIN_THROTTLE_MAX_WAIT` (both `PT15M`). Nothing locks an account for good: once the wait
is over the right password works, and a successful sign-in clears that username and address. The
counts live in memory and a restart clears them. Each refused attempt is logged at WARN and
counted in the `requel.login.throttled` metric.

**Behind a reverse proxy**, every request reaches Requel from the proxy's address, so all users
would share one per-address count. Set `SERVER_FORWARD_HEADERS_STRATEGY=native`: Tomcat then takes
the client's address from the proxy's `X-Forwarded-For` header. It accepts that header only from
private and loopback addresses; for a proxy on a public address, also set
`SERVER_TOMCAT_REMOTEIP_INTERNAL_PROXIES` to a regular expression matching it. Don't set it without
a proxy: anyone could then send their own `X-Forwarded-For` and pick the address they are counted
under. The Compose file leaves it off for that reason.

## Before you expose it

- `REQUEL_JWT_SECRET` is set to a random value and kept somewhere safe. Requel refuses to start
  without one (except with the `dev` profile).
- The **admin** password is no longer `admin` (Requel makes you change it at the first sign-in).
- The `dev` profile is **not** active.
- Requel sits behind HTTPS (a reverse proxy such as nginx or Caddy terminating TLS).
- Behind that proxy, `SERVER_FORWARD_HEADERS_STRATEGY=native` is set, so the
  [sign-in limits](#sign-in-limits) count each client's address, not the proxy's.
- The database is backed up on a schedule.

## Troubleshooting

- **Nothing answers on port 8080 for a few minutes after the first start.** The dictionary is
  loading. Watch the log for `Database initialization complete.`
- **`REQUEL_JWT_SECRET is not set` or `... needs at least 32` at startup.** Set the secret as
  above. With Compose, check `.env` is next to `docker-compose.yml`.
- **`Database ... has N tables but no Flyway history`.** It is a Requel 1.0/1.1 database (or
  not a Requel database). See [Upgrading](#upgrading).
- **`... is not a Requel 1.0.1, 1.0.2 or 1.1.0 schema, so it can't be upgraded in place`.** The
  message names the first difference. Nothing was changed; move the projects by XML (see
  [Upgrading](#upgrading)).
- **`... did not produce the expected schema`.** The in-place upgrade changed the database but
  didn't finish. Restore the backup and report the message as a GitHub issue.
- **`Communications link failure`.** Requel can't reach MySQL: check the URL's host and port,
  and that the database container is healthy (`docker compose ps`).
- **Port already in use.** Change the published port (`"8081:8080"` in the compose file) or
  `SERVER_PORT` for the jar.
