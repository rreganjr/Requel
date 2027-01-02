# AI Assistant Setup Guide

This guide explains how to turn on Requel's AI requirements‑review assistant, step by step. It
assumes **no prior experience** with API keys, environment variables, or Spring configuration —
every step is spelled out. If you already know a step, skip ahead.

Requel can use **one** AI provider at a time: a hosted one with an API key (**OpenAI**,
**Anthropic** or **Google Gemini**), or a **local model you run yourself in Docker** (no account,
no API key, nothing leaves your machine — see
[Section 4](#4-run-a-local-ai-model-in-docker-no-api-key)). Everything is configured with
**environment variables** and an optional provider profile, so there is nothing to edit inside
the application's configuration files.

> **Spring AI migration (issue #77).** Requel's provider layer was rebuilt on Spring AI's
> `ChatClient`, replacing the hand-rolled OpenAI/Anthropic/OpenAI-compatible clients with one
> adapter. What changed for configuration:
> - **Provider selection now has Spring profiles** — `ai-openai`, `ai-ollama`, `ai-gemini`, and
>   `ai-anthropic` each enable the assistant and set that provider's transport defaults, so you only
>   supply the secret (`REQUEL_AI_API_KEY`) at start time. See
>   [Section 3a](#3a-quick-start-pick-a-provider-with-a-spring-profile). The `REQUEL_AI_*` env vars
>   still work as overrides.
> - **Anthropic is available again** — via the native Spring AI Anthropic starter and the
>   `ai-anthropic` profile (or `REQUEL_AI_PROVIDER=anthropic`). OpenAI, OpenAI-compatible servers
>   (Ollama, vLLM, LM Studio, LocalAI), Gemini's OpenAI-compatible endpoint, and `noop` are all
>   supported.
> - **`REQUEL_AI_BASE_URL` replaces `REQUEL_AI_ENDPOINT`** for local/OpenAI-compatible servers, and
>   it is the server **root** (e.g. `http://localhost:11434`) — `/v1/chat/completions` is added to
>   it. The old full-URL `REQUEL_AI_ENDPOINT` is no longer read.
> - **`REQUEL_AI_STRUCTURED_OUTPUT_MODE` is gone** — Spring AI requests structured output and Requel
>   validates it.
> - **Timeout/retries** are now Spring AI's; `REQUEL_AI_MAX_RETRIES` is still bridged, and a request
>   may take 30 minutes (see [Section 9](#9-full-settings-reference)).

By the end you will have:

1. An account and an API key with your chosen provider (OpenAI, Anthropic or Gemini).
2. That key stored safely as an environment variable on the machine that runs Requel.
3. A small set of `REQUEL_AI_*` environment variables that turn the assistant on.
4. A working test that confirms the assistant runs.

---

## 1. What this feature does (and what it costs)

Requel can ask an external AI model to **review a requirement** — a goal, story, actor, use case,
scenario, or step — and report quality problems such as ambiguity, missing detail, or untestable
wording. Those findings are attached to the entity as discussion **issues** and **notes**, exactly
like the findings the built‑in checks produce.

A few things to understand before you start:

- **It is off by default.** Requel ships with the AI assistant disabled. Nothing leaves your
  network until you deliberately turn it on.
- **It only runs when explicitly asked.** The assistant does **not** run automatically every time
  someone edits a requirement. It runs only when a "requirements review" is requested for a
  specific entity (see [Section 5](#5-using-the-assistant)).
- **It sends data to your AI provider.** When a review runs, the text of the entity (and a small
  amount of surrounding context) is sent to OpenAI's or Anthropic's servers to be analyzed. Do not
  enable this for projects whose contents may not leave your organization without approval.
- **It costs money.** Providers charge per use, based on the amount of text sent and received.
  Costs are usually small per review, but they are not zero. You control spending limits in your
  provider account, and Requel records how many tokens each review used.

---

## 2. Pick a provider, then create an account and API key

**Keep the key secret.** Never paste your API key into the Requel UI, a chat message, a Git
commit, a screenshot, or anywhere public. The steps below store it as an *environment variable*,
which keeps it out of Requel's configuration files.

Follow **2a** for OpenAI or **2b** for Anthropic (for Gemini, create a key in Google AI Studio
and use the `ai-gemini` profile in Section 3a). If you'd rather run a local model with no key at
all, skip this section and go to [Section 4](#4-run-a-local-ai-model-in-docker-no-api-key).

### 2a. OpenAI

1. Go to **https://platform.openai.com** and sign in or create an account. This is the *developer
   platform*, separate from the ChatGPT consumer product — you need a platform account here.
2. Add a payment method and a spending limit under **Settings → Billing → Limits**. This caps what
   Requel can ever spend.
3. Open **https://platform.openai.com/api-keys** and click **Create new secret key**. Name it
   `requel`.
4. **Copy the key immediately** (it starts with `sk-`) and store it somewhere safe — OpenAI shows
   it only once.
5. Pick a model id from **https://platform.openai.com/docs/models** (start with a smaller, cheaper
   general‑purpose model if unsure). You'll use this as `REQUEL_AI_MODEL`.

### 2b. Anthropic (Claude)

> Turn Anthropic on with the `ai-anthropic` profile ([Section 3a](#3a-quick-start-pick-a-provider-with-a-spring-profile)):
> it selects the Anthropic client. The environment-variable-only route in Section 3 is shaped for
> OpenAI-style servers.

1. Go to **https://console.anthropic.com** and sign in or create an account.
2. Add a payment method and a spending limit under the **Billing / Limits** settings. This caps
   what Requel can ever spend.
3. Open the **API keys** page in the console and click **Create Key**. Name it `requel`.
4. **Copy the key immediately** (it starts with `sk-ant-`) and store it somewhere safe — the
   console shows it only once.
5. Pick a model id from **https://docs.claude.com/en/docs/about-claude/models** (a current Claude
   model). You'll use this as `REQUEL_AI_MODEL`.

---

## 3a. Quick start: pick a provider with a Spring profile

The simplest way to turn the assistant on is to activate one of the built-in **AI provider
profiles**. Each profile enables the assistant (`requel.ai.enabled=true`), selects the provider, and
sets that provider's transport defaults (base URL, default model). You then supply just the secret —
`REQUEL_AI_API_KEY` — in the environment, and optionally override the model with `REQUEL_AI_MODEL`.

| Profile | Provider | Notes |
| --- | --- | --- |
| `ai-openai` | Hosted OpenAI | Needs `REQUEL_AI_API_KEY` (an `sk-...` key). Default model `gpt-4o-mini`. |
| `ai-ollama` | Local Ollama | No key needed. The model must be **pulled** on the Ollama server first (`ollama pull llama3.1`); set `REQUEL_AI_MODEL` to that model. Point at a remote/container server with `REQUEL_AI_BASE_URL` (default `http://localhost:11434`). |
| `ai-gemini` | Google Gemini | Uses Gemini's OpenAI-compatible endpoint. Needs `REQUEL_AI_API_KEY` (Google AI Studio key). Default model `gemini-3.6-flash`. |
| `ai-anthropic` | Anthropic Claude | Native Spring AI Anthropic starter. Needs `REQUEL_AI_API_KEY` (an `sk-ant-...` key). Default model `claude-sonnet-5-5`. |
| `ai-cli` | Your local `claude` / `codex` CLI | **Development only.** No API key: drives the CLI you are logged in to. See [Section 10](#10-development-only-the-cli-provider). |

Activate a profile alongside your normal run profile (comma-separated). For example, with the
packaged JAR:

```bash
REQUEL_AI_API_KEY=sk-... \
  java -jar modules/requel-app/target/requel-app-*.jar \
  --spring.profiles.active=ai-openai --server.port=8080 \
  '--spring.datasource.url=jdbc:mysql://127.0.0.1:3306/requel?...' \
  --spring.datasource.username=root --spring.datasource.password=password
```

For a local model with Ollama (no key), after `ollama pull llama3.1`:

```bash
REQUEL_AI_MODEL=llama3.1 \
  java -jar modules/requel-app/target/requel-app-*.jar \
  --spring.profiles.active=ai-ollama --server.port=8080 ...
```

Notes:

- The API key has a **dummy default** so the app still boots with no key set (e.g. in tests/CI), but
  a real review call needs a real key. Supply it via `REQUEL_AI_API_KEY` at start time. (Avoid
  exporting `REQUEL_AI_API_KEY=` *empty* — an empty value is not the same as unset and will fail the
  provider's key check.)
- A profile only sets defaults; any `REQUEL_AI_*` variable you also set still wins (see
  [Section 3](#3-turn-the-assistant-on-with-environment-variables) and the
  [full reference](#9-full-settings-reference)).
- The profile files live at `modules/requel-app/src/main/resources/application-ai-*.properties`.

If you'd rather not use a profile, the environment-variable approach in Section 3 still works
exactly as before.

---

## 3. Turn the assistant on with environment variables

Requel reads all of its AI settings from environment variables whose names start with
**`REQUEL_AI_`**. When Requel starts, it looks them up and configures itself accordingly. (Spring,
the framework underneath Requel, automatically maps an environment variable like
`REQUEL_AI_API_KEY` onto its internal setting `requel.ai.api-key` — you don't need to know the
internal names.)

Environment variables are only read **when the app starts**, so after changing any of them you
must **restart** Requel.

Set the variables below, then restart Requel. Use the block for your chosen provider; the variable
*names* are identical for both — only `REQUEL_AI_PROVIDER`, `REQUEL_AI_MODEL`, and the key value
differ. That's the whole point of the unified `REQUEL_AI_API_KEY`: switching providers means
changing three values, not learning a new variable name.

### The variables

| Variable | Required? | What to set it to |
| --- | --- | --- |
| `REQUEL_AI_ENABLED` | yes | `true` to turn the assistant on. |
| `REQUEL_AI_PROVIDER` | yes | `openai`, `openai-compat` (local/self-hosted, see Section 4), or `noop` (test plumbing, no network). For Anthropic or Gemini use the `ai-anthropic` / `ai-gemini` profile. |
| `REQUEL_AI_MODEL` | yes | The model id you chose in Section 2 (or the local model name for `openai-compat`). |
| `REQUEL_AI_API_KEY` | yes\* | Your provider API key (`sk-...`). \*Optional for a local `openai-compat` server that doesn't require one (any non-blank value works). |
| `REQUEL_AI_BASE_URL` | no | Leave unset for hosted `openai` (the default `https://api.openai.com` is used). **Set for `openai-compat`** — the server **root**, without a slash at the end (e.g. `http://localhost:11434`); `/v1/chat/completions` is added to it. |
| `REQUEL_AI_PROJECT_ALLOWLIST` | no | Comma‑separated project ids allowed to use AI. Unset = all projects. |

### macOS / Linux (Terminal)

Set the variables in the **same terminal session** where you'll start Requel. For **OpenAI**:

```bash
export REQUEL_AI_ENABLED=true
export REQUEL_AI_PROVIDER=openai
export REQUEL_AI_MODEL=<your-openai-model-id>
export REQUEL_AI_API_KEY="sk-your-openai-key"
```

(For Anthropic or Gemini, use the `ai-anthropic` or `ai-gemini` profile from Section 3a and set
only `REQUEL_AI_API_KEY`, plus `REQUEL_AI_MODEL` to override the default model.)

To make them permanent, add the same `export` lines to `~/.zshrc` (modern macOS) or `~/.bashrc`
(most Linux), then run `source ~/.zshrc`. Confirm with:

```bash
echo $REQUEL_AI_PROVIDER $REQUEL_AI_MODEL
echo $REQUEL_AI_API_KEY
```

### Windows (PowerShell)

For the current window (OpenAI shown):

```powershell
$env:REQUEL_AI_ENABLED = "true"
$env:REQUEL_AI_PROVIDER = "openai"
$env:REQUEL_AI_MODEL = "<your-openai-model-id>"
$env:REQUEL_AI_API_KEY = "sk-your-openai-key"
```

To persist for your user account (takes effect in *new* windows), use `setx` for each, e.g.
`setx REQUEL_AI_API_KEY "sk-your-openai-key"`, then reopen PowerShell.

### Docker / docker‑compose

Add the variables under the app service's `environment:` section in `docker-compose.yml`:

```yaml
services:
  app:
    environment:
      - REQUEL_AI_ENABLED=true
      - REQUEL_AI_PROVIDER=openai            # or: anthropic
      - REQUEL_AI_MODEL=${REQUEL_AI_MODEL}
      - REQUEL_AI_API_KEY=${REQUEL_AI_API_KEY}
```

The `${...}` syntax pulls each value from your shell's environment so the secret isn't written
into the file.

> You do **not** need to edit `application.properties`. The defaults there leave the assistant off;
> these environment variables override them at startup. (If you ever must keep a vendor‑specific
> key variable name like `OPENAI_API_KEY`, set `REQUEL_AI_API_KEY_ENVIRONMENT_VARIABLE` to that
> name and Requel will read the key from it instead.)

---

## 4. Run a local AI model in Docker (no API key)

If you can't get a cloud API key (or don't want your data leaving the building), you can run a
model **locally** and point Requel at it. The `openai-compat` provider talks to any server that
implements the OpenAI‑style `POST /v1/chat/completions` API — including
[Ollama](https://ollama.com), LM Studio, vLLM, and LocalAI. This guide uses **Ollama** because it
runs in one Docker command.

> **Structured‑output note.** Spring AI requests structured output (forcing guaranteed‑shape JSON)
> and Requel validates it; there is no longer a `REQUEL_AI_STRUCTURED_OUTPUT_MODE` knob. Cloud
> OpenAI enforces a strict schema natively; local servers vary in how strictly they honor it, but
> Spring AI also embeds the schema in the prompt so the model returns schema‑shaped JSON either way.
> Smaller local models are less precise than the big cloud ones — expect rougher findings. For
> *proving the pipeline*, it's perfect.

### 4a. Ollama in Docker, Requel running on your machine

Use this when you start Requel from the jar (or `mvn spring-boot:run`) directly on your computer.

1. Start Ollama and pull a model (one time):

   ```bash
   docker run -d -v ollama:/root/.ollama -p 11434:11434 --name ollama ollama/ollama
   docker exec -it ollama ollama pull qwen2.5:3b
   ```

   > **Pick a model that fits your RAM.** A small model like `qwen2.5:3b` (~2 GB, and notably
   > better at structured JSON than similarly sized models) or `llama3.2:3b` runs comfortably and
   > is fine for proving the pipeline. Big models (e.g. `llama3.1` 8B) need 6–8 GB+ or Ollama gets
   > killed mid-run — see the OOM note in Section 7. For real reviews see
   > [Section 4c](#4c-a-local-model-big-enough-for-real-reviews), including the context length.

2. Point Requel at it (same terminal you start Requel from):

   ```bash
   export REQUEL_AI_ENABLED=true
   export REQUEL_AI_PROVIDER=openai-compat
   export REQUEL_AI_BASE_URL=http://localhost:11434   # server ROOT; /v1/chat/completions is added to it
   export REQUEL_AI_MODEL=llama3.1
   export REQUEL_AI_API_KEY=ollama          # ignored by Ollama; any non-blank value
   ```

3. Start Requel and use it as normal (Section 5).

### 4c. A local model big enough for real reviews

The small models above prove the pipeline; for reviews worth reading you need a larger model and
three settings. Issue #365 scored the review definitions on two models that fit a 36 GB Apple
Silicon Mac; the results are in `doc/work/2.1/365-local-model-eval.md`.

| Model | Ollama tag | Download | Per review | Planted flaws found | Notes |
| --- | --- | --- | --- | --- | --- |
| Gemma 4, 26B mixture-of-experts (4B active) | `gemma4:26b` | ~18 GB | ~14 s | 80% | **use this one**; every reply valid, policy pass clean |
| Qwen 3.6, 27B dense | `qwen3.6:27b` | ~17 GB | ~70 s | 84% | more false findings; sometimes replies `{}` |

The frontier model the definitions were tuned on finds 100%. Both local models find the plain
flaws (a person named instead of a role, two actions in one step, a circular definition) every
time and miss the subtle goal flaws (a duplicate of another goal, a rule stated only as who may
*not*, an unstated assumption, an "every alert" goal that no alerts satisfy).

1. **Set Ollama's context length.** A review prompt is the definition's instructions plus the
   entity's context pack (up to `requel.ai.max-input-tokens`, 16,000 by default), and a prompt
   longer than the context is cut without an error, so the model reviews half a prompt. Older
   Ollama releases default to 4,096 tokens; newer ones pick a default from the GPU memory. Set it
   explicitly:

   ```bash
   osascript -e 'quit app "Ollama"'     # macOS: the menu-bar app holds the port; quit it first
   OLLAMA_CONTEXT_LENGTH=32768 ollama serve
   ```

   (With Docker, pass `-e OLLAMA_CONTEXT_LENGTH=32768` to `docker run`.) Check with `ollama ps`
   while a model is loaded: `PROCESSOR` should read `100% GPU`. A CPU/GPU split means the model
   and its context don't fit; use 24576.
2. Pull the model, e.g. `ollama pull gemma4:26b`, and start Requel with the `ai-ollama` profile
   and `REQUEL_AI_MODEL=gemma4:26b` (Section 3a).
3. **Turn thinking off.** Both models reason before they answer unless told not to. Add this to
   the `java -jar` command (or set `SPRING_AI_OPENAI_CHAT_REASONINGEFFORT=none`):

   ```bash
   --spring.ai.openai.chat.reasoning-effort=none
   ```

   With thinking on, `qwen3.6:27b` took about 4 minutes per review instead of about 70 s, and
   found no more flaws (it did raise fewer false ones). The thinking also counts against the
   output cap (`REQUEL_AI_MAX_OUTPUT_TOKENS`, 4,000), and 3 reviews in 39 used it all up and
   failed with no answer.

To see exactly what Requel sends a local model and what comes back, run
`scripts/ai-eval/capture-proxy.py` between them and point `REQUEL_AI_BASE_URL` at it; see
`scripts/ai-eval/README.md`.

### 4b. Everything in Docker (Requel + database + Ollama together)

For a one‑command, fully self‑contained setup, use the bundled compose file
**`docker-compose.local-ai.yml`** at the repo root. It runs MySQL, Requel, and Ollama on one
network and wires the AI variables for you (the app reaches Ollama by the service name `ollama`,
not `localhost`).

```bash
# start all three containers
docker compose -f docker-compose.local-ai.yml up -d

# pull the model into the Ollama container (one time; cached in a named volume)
# this must match REQUEL_AI_MODEL in the compose file (default: qwen2.5:3b)
docker compose -f docker-compose.local-ai.yml exec ollama ollama pull qwen2.5:3b
```

Then open Requel at http://localhost:8080/ and trigger a review (Section 5).

The AI settings in this compose file are **hardcoded** (provider, endpoint, key, model) — it's
tied to the bundled Ollama service, so they never vary, and fixing the model means a stray
`REQUEL_AI_*` in your shell can't leak into the container. To use a different model, edit the
`REQUEL_AI_MODEL=qwen2.5:3b` line in `docker-compose.local-ai.yml` to a name you've pulled, then
recreate the app container:

```bash
docker compose -f docker-compose.local-ai.yml exec ollama ollama pull llama3.1   # pull it first
# (after editing REQUEL_AI_MODEL in the compose file)
docker compose -f docker-compose.local-ai.yml up -d --force-recreate web
```

> **Why `http://ollama:11434` and not `localhost`?** Inside Docker, each container's `localhost`
> is itself. Containers reach each other by service name on the shared network, so the compose
> file sets `REQUEL_AI_BASE_URL=http://ollama:11434` (the server root). If you instead run Ollama
> in Docker but Requel on the host (Section 4a), use `http://localhost:11434`; if Requel is in
> Docker but Ollama is on the host, use `http://host.docker.internal:11434`.

After setting the variables, **restart Requel**. On startup you should see a log line confirming
the assistant is active, including the provider and model (never the key):

```
AI requirements-review assistant enabled (provider=openai, model=..., projectAllowlist=all projects)
```

---

## 5. Using the assistant

The assistant runs only when a review is **explicitly requested** for one entity. Reviewable
entity types are **Goal, Story, Actor, UseCase, Scenario, Step and GlossaryTerm**. Its findings
are added to the entity as issues and notes, which you discuss and resolve like any other.

**Who can request one.** Anyone with access to the entity's project: a stakeholder on it, or a
system administrator. No edit permission is needed. On top of that, the review has to be able to
run there: AI on for the server (`REQUEL_AI_ENABLED`), the project on
`REQUEL_AI_PROJECT_ALLOWLIST` when that is set, and the review for that type not switched off in
the project's Assistants page.

### Re-running the automatic checks

The spelling, wording and step checks don't use AI. They run after each edit, and *Re-run checks* on
the Assistants page runs them again on the whole project. The dialog starts with the checks the
project has on. Any others can be chosen for that run only, including one the project has switched
off. A run changes only the issues of the checks it ran.

The command is `AnalyzeProject`. Its optional `assistantIds` names the checks, by the ids that
`GET /api/projects/{name}/assistants` marks `automatic`. Leave it out to run what the project has on.
An empty list, or an id that isn't an automatic check, is refused.

### From the editor

Open a goal, story, actor, use case, scenario or glossary term. **Review with AI** sits beside
**Save**, below the details form, and is shown only when a review can run for that item.

- It is disabled while the form has unsaved changes: the review reads the *saved* text, so save
  first.
- After you press it, the status beside it follows the run ("AI review queued…", "AI review
  running…") and ends with "AI review done: 2 issues and 1 note, in Annotations below" or "AI
  review failed: …" with the reason. The Annotations section reloads when the review is done.
- Leaving the page doesn't stop the review; come back and the status picks it up again.
- Pressing it while a review of the item is still queued or running follows that review rather
  than starting (and paying for) another.

A step's page has no **Review with AI** button, so a step is reviewed from an agent or the command line
below.

### From an agent (MCP)

When AI is on, the MCP server offers two tools. Both take `projectName`, `entityType` and
`entityId`, and the entity must be in that project.

- **`requestAiReview`** queues a review and returns its `runId` (and `policyRunId` when a project
  policy also applies, see [11a](#11a-policies-cross-cutting-checks)). It is offered only when
  write tools are (`requel.gateway.write.enabled`), since its findings are written to the project.
  When the review can't run, the tool says why (AI off, project not allowlisted, or the type's
  review switched off).
- **`getAiReview`** reads the latest review: `status` (`QUEUED`, `RUNNING`, `SUCCEEDED`,
  `FAILED`), `errorSummary`, the model's `summary` and the `findings` (type, kind, severity, text,
  and the id of the issue or note each became). `taskType: POLICY_REVIEW` reads the policy pass.
  Poll it until the status is `SUCCEEDED` or `FAILED`.

### From the command line

```bash
requel review request <project> <type> <id> --wait   # queue a review and print it when it's done
requel review show <project> <type> <id>             # the latest review; --policy for the policy pass
```

`--wait` checks every 3 seconds for up to 5 minutes, then prints the findings; without it the
command prints the run id and returns. `--output json` prints the run as JSON. A review that
can't run exits with the reason, as does a request to a server with gateway writes disabled.

### From scripts (the HTTP API)

The editor uses three endpoints under `/api/ai/reviews`, with a login token (`POST
/api/auth/login` returns one; `admin` / `admin` on a development install):

```bash
TOKEN=...   # the "token" from /api/auth/login
curl "http://localhost:8080/api/ai/reviews/availability?entityType=UseCase&entityId=2" \
  -H "Authorization: Bearer $TOKEN"     # {"available":true,"reason":null}
curl -X POST "http://localhost:8080/api/ai/reviews?entityType=UseCase&entityId=2" \
  -H "Authorization: Bearer $TOKEN"     # 202 {"runId":"...","policyRunId":null}
curl "http://localhost:8080/api/ai/reviews?entityType=UseCase&entityId=2" \
  -H "Authorization: Bearer $TOKEN"     # the latest run; 204 when never reviewed
```

The POST answers `409 AI_REVIEW_UNAVAILABLE` with the reason when a review can't run, `404` for an
unknown entity, `403` without access to its project, `400` for a type that isn't reviewable and
`401` when the token is missing or expired. The read takes `taskType=POLICY_REVIEW` for the policy
pass.

---

## 6. Verifying your setup

1. **App starts and logs the assistant line** (Section 4). If you don't see it, `REQUEL_AI_ENABLED`
   isn't `true` in the environment that launched Requel.
2. **Request a review** (Section 5): the editor's status ends with "AI review done", or the
   POST answers **202 Accepted**.
3. **Check the entity's annotations** in the UI for new AI‑sourced issues/notes after a few
   seconds.
4. **Confirm the provider call succeeded** by checking the `assistant_usages` table — each
   successful review records a row with the provider, model, token counts, estimated cost, and
   latency:

   ```sql
   SELECT provider, model, input_tokens, output_tokens, cost_estimate, latency_ms
   FROM assistant_usages ORDER BY id DESC LIMIT 1;
   ```

   The `provider` should match what you configured (`openai` or `openai-compat`). A failed call
   writes **no** row, so a stale `noop` row from an earlier test is a sign the latest run errored —
   check the log.

The provider‑specific live end‑to‑end ITs were removed in the Spring AI port (the per‑provider
HTTP plumbing they exercised is now Spring AI's). CI runs no‑network by default (`provider=noop`);
to exercise a real provider, configure `REQUEL_AI_*` for OpenAI (or a local `openai-compat` server)
and run a review against a live instance as in Section 5. A reusable opt‑in smoke test over the
Spring AI adapter is a follow‑up.

---

## 7. Troubleshooting

**The startup log shows `provider=noop`, or the usage row says `noop`.**
`REQUEL_AI_PROVIDER` wasn't set to `openai`/`openai-compat` in the environment that launched Requel,
so the built‑in stub is active. Confirm the variable, then restart.

**Reviews return 202 but no annotations appear.**
The review runs in the background — give it a few seconds. If nothing ever appears, check the
application log for a `RequirementsReviewAssistant` warning.

**No Review with AI button in the editor.**
A review can't run for that item. The availability call says why
(`GET /api/ai/reviews/availability?entityType=&entityId=`): AI is off on the server, the project
isn't on `REQUEL_AI_PROJECT_ALLOWLIST`, or the review for that type is switched off in the
project's Assistants page. A request answers `409 AI_REVIEW_UNAVAILABLE` with the same reason.

**Log mentions a missing API key.**
`REQUEL_AI_API_KEY` isn't visible to the running app. Confirm with `echo $REQUEL_AI_API_KEY`
(macOS/Linux) **in the same session that launched Requel** — a common mistake is setting it in one
terminal but starting Requel from another. For Docker, confirm it's passed into the container.

**HTTP 429 `insufficient_quota` / quota or billing errors.**
Your provider account is out of credits, has no payment method, or the key was disabled. Check your
provider's billing page. This is not a Requel problem.

**HTTP 500 `llama-server ... signal: killed` (local Ollama).**
The model server was killed for running out of memory. The model is too large for the RAM Docker
has. Either raise Docker Desktop's memory (Settings → Resources → Memory) well above the model
size, or use a smaller model (e.g. `llama3.2:3b` or `qwen2.5:3b` instead of an 8B). Remember to
`ollama pull` the new model and point `REQUEL_AI_MODEL` at it. Local CPU inference is also slow. A
request may take 30 minutes; for a model that needs longer, set `SPRING_AI_OPENAI_TIMEOUT` (for
example `60m`), or prefer a smaller/faster model.

**HTTP 404 `model '<name>' not found` (local Ollama).**
`REQUEL_AI_MODEL` names a model the server hasn't pulled. Run `ollama pull <name>` and confirm with
`ollama list`; the value must match exactly.

**Reviews are skipped with a "maxInputTokens" warning.**
The entity's context was larger than the input cap (`REQUEL_AI_MAX_INPUT_TOKENS`, default 16000).
This is the cost guardrail working. Raise it only if you accept sending (and paying for) more text.

**403 Forbidden when requesting a review.**
Your user isn't a stakeholder or an administrator on that entity's project. (A project missing
from `REQUEL_AI_PROJECT_ALLOWLIST` is a 409 naming that, not a 403.)

**401 Unauthorized.**
Your login token is missing or expired (tokens last `requel.jwt.expiry-hours`, 8h by default). Log
in again and reuse the fresh token.

**Wrong model id.**
If `REQUEL_AI_MODEL` isn't a real model for the selected provider, the call returns a provider
error (a `warn` in the log) rather than a usage row. Re‑check the id against the provider's model
list.

---

## 8. Turning it back off

Set `REQUEL_AI_ENABLED=false` (or unset it) and restart. The assistant is no longer registered and
no data is sent to any provider. You can leave the other variables in place; they're simply unused
while the feature is off.

---

## 9. Full settings reference

Since the Spring AI port (issue #77), Requel keeps only its governance settings under
`requel.ai.*`; transport (key, base-url, model, output cap, retries) is owned by Spring AI under
`spring.ai.*`. The familiar `REQUEL_AI_*` environment variables still work — `application.properties`
bridges them to the matching `spring.ai.*` setting.

**Requel governance (`requel.ai.*`):**

| Environment variable | Property | Default | What it does |
| --- | --- | --- | --- |
| `REQUEL_AI_ENABLED` | `requel.ai.enabled` | `false` | Master switch. Must be `true` to register the assistant. |
| `REQUEL_AI_PROVIDER` | `requel.ai.provider` | `noop` | Selects the client: `openai`, `openai-compat` (local/self-hosted), `noop` (stub, no network), or `cli` (development only, [Section 10](#10-development-only-the-cli-provider)). `anthropic` is selected by the `ai-anthropic` profile. Exactly one is active. |
| `REQUEL_AI_MODEL` | `requel.ai.model` | `noop` | Model id; also bridged to `spring.ai.openai.chat.model` so the call and the usage report stay in sync. |
| `REQUEL_AI_MAX_INPUT_TOKENS` | `requel.ai.max-input-tokens` | `16000` | App-side safety cap on input size; oversize reviews are skipped with a warning. |
| `REQUEL_AI_PROJECT_ALLOWLIST` | `requel.ai.project-allowlist` | *(empty = all)* | CSV of project ids permitted to use AI. |
| `REQUEL_AI_DEFINITIONS_MAX_PER_PROJECT` | `requel.ai.definitions.max-per-project` | `50` | How many definitions one project may own ([Section 11c](#11c-project-authored-definitions)). |

**Transport, bridged to Spring AI (`application.properties`):**

| Environment variable | Bridged to | Default | What it does |
| --- | --- | --- | --- |
| `REQUEL_AI_API_KEY` | `spring.ai.openai.api-key` | `not-set` | Provider API key. The placeholder default lets the app boot with AI disabled; set a real key for `openai`. Optional (any non-blank value) for a local `openai-compat` server. |
| `REQUEL_AI_BASE_URL` | `spring.ai.openai.base-url` | `https://api.openai.com` | Server **root** for `openai-compat`, without a slash at the end (e.g. `http://localhost:11434`); `/v1/chat/completions` is added to it. Replaces the old full-URL `REQUEL_AI_ENDPOINT`. |
| `REQUEL_AI_MAX_OUTPUT_TOKENS` | `spring.ai.openai.chat.max-tokens` | `4000` | Cap on how much the model may write back. |
| `REQUEL_AI_MAX_RETRIES` | `spring.ai.openai.max-retries` | `3` | Retries on a temporary (429/5xx) error, after the first try. |
| `SPRING_AI_OPENAI_TIMEOUT` | `spring.ai.openai.timeout` | `30m` | How long one try may take. A try that runs into it counts as a temporary error and is repeated, so with 3 retries a model that never answers can hold a run for 2 hours. |
| `SPRING_AI_OPENAI_CHAT_TEMPERATURE` | `spring.ai.openai.chat.temperature` | `0.7` | How much the answers may vary. Some newer models refuse a temperature: set the variable to nothing, and none is sent. |

The `ai-anthropic` profile bridges the same `REQUEL_AI_*` variables to the matching
`spring.ai.anthropic.*` settings. Its timeout is `SPRING_AI_ANTHROPIC_TIMEOUT`. It sends no
temperature.

> **Removed in the port:** `REQUEL_AI_ENDPOINT` (use `REQUEL_AI_BASE_URL`),
> `REQUEL_AI_STRUCTURED_OUTPUT_MODE` (Spring AI owns structured output),
> `REQUEL_AI_API_KEY_ENVIRONMENT_VARIABLE`, and `REQUEL_AI_TIMEOUT` (use `SPRING_AI_OPENAI_TIMEOUT`).
> Setting them has no effect.
>
> **Changed in 2.4, with Spring AI 2:**
>
> - Write `REQUEL_AI_BASE_URL` without a slash at the end. 2.3 took either. Now the slash stays, and
>   the request goes to `//v1/chat/completions`, which a server may refuse.
> - `REQUEL_AI_COMPLETIONS_PATH`, which only the `ai-gemini` profile read, no longer has an effect. If
>   it is set, a warning at startup says so. `/chat/completions` is always added to
>   `REQUEL_AI_BASE_URL` there.
> - One try may take 30 minutes. 2.3 had no limit.
> - If you set a `spring.ai.*` property yourself: `spring.ai.openai.base-url` must now end in `/v1`,
>   `spring.ai.openai.chat.completions-path` is gone, and `spring.ai.retry.*` no longer has an effect.
> - The `ai-anthropic` profile sends no temperature, where 2.3 sent 0.8. The version of Anthropic's API
>   that it now uses refuses one. If you set one, it is left out, and the log has a warning.
> - The `ai-anthropic` profile sends the key in the `Authorization: Bearer` header instead of
>   `x-api-key`, which matters only if a proxy of your own in front of Anthropic reads that header.

---

## 10. Development only: the cli provider

> **Development only.** The `cli` provider drives an interactively authenticated `claude` or
> `codex` CLI on **your own machine**, on your own subscription. It is **not** a supported
> deployment provider, does **not** work in the Docker image (there is no logged-in CLI there), and
> must **not** be used to serve other users. Until #262 lands it sends project text unredacted, so
> run it on test projects only.

It exists so prompt and analysis work (epic #258) can move forward without an API key.

**How it works.** Requel writes the review prompt (task guidance, the JSON request, and the output
schema with a "reply with JSON only" instruction) to the CLI's **stdin** and reads its reply from
stdout. The command is an argv list from configuration, so no project text is ever put on a command
line. The child process:

- gets only `PATH`, `HOME`, `USER`, `LANG`, `TMPDIR`, plus any names you list in
  `requel.ai.cli.env`. Tokens in your shell (e.g. `GH_TOKEN`) never reach it;
- runs in a fresh empty temp directory, deleted afterwards;
- runs with tools off and no MCP servers, so a review cannot edit files, run commands, or call back
  into Requel's own `/api/mcp`;
- is killed at `requel.ai.cli.timeout`, and its output is rejected if it exceeds
  `requel.ai.cli.max-output-bytes`.

A CLI that fails (not logged in, non-zero exit, timeout, non-JSON reply) fails the review run: the
run is `FAILED` with the error and the first part of the CLI's stderr, and no annotations are
written.

**claude (default in the profile):**

```bash
java -jar modules/requel-app/target/requel-app-2.0.0-dev.jar \
  --spring.profiles.active=dev,ai-cli --server.port=8080 \
  --requel.ai.cli.command="$(which claude)" \
  '--spring.datasource.url=jdbc:mysql://127.0.0.1:3306/requel?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC' \
  --spring.datasource.username=root --spring.datasource.password=password
```

To run the latest published release this way, with `ng serve` beside it, use
`./scripts/run-latest-release.sh`. It downloads the jar from GitHub, so nothing has to be built.

Then request a review as in [Section 5](#5-using-the-assistant): **Review with AI** in the editor,
`requel review request`, or `POST /api/ai/reviews`.

The profile invokes `claude -p --output-format json --tools "" --strict-mcp-config --max-turns 1`.
The JSON envelope reports tokens and cost, so `assistant_usages` rows carry them.

**codex:** override the output format and the whole args list on the command line. A list given
in one property source replaces the profile's list entirely, so no claude arguments are left over:

```bash
java -jar modules/requel-app/target/requel-app-2.0.0-dev.jar \
  --spring.profiles.active=dev,ai-cli --server.port=8080 \
  --requel.ai.cli.command="$(which codex)" --requel.ai.model=codex-cli \
  --requel.ai.cli.output-format=raw \
  '--requel.ai.cli.args[0]=exec' '--requel.ai.cli.args[1]=--sandbox' \
  '--requel.ai.cli.args[2]=read-only' '--requel.ai.cli.args[3]=--skip-git-repo-check' \
  '--requel.ai.cli.args[4]=-' \
  '--spring.datasource.url=jdbc:mysql://127.0.0.1:3306/requel?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC' \
  --spring.datasource.username=root --spring.datasource.password=password
```

codex reports no usage, so only latency is recorded.

**Settings (`requel.ai.cli.*`):**

| Property | Default | What it does |
| --- | --- | --- |
| `command` | *(none)* | Absolute path to the CLI. Required; the app refuses to start without it. Also `REQUEL_AI_CLI_COMMAND`. |
| `args` | profile's claude set | argv after the command. Use indexed form (`args[4]=`) for an empty argument. |
| `output-format` | `claude-json` | `claude-json` (the `-p --output-format json` envelope) or `raw` (stdout is the reply). |
| `env` | *(empty)* | Extra environment variable names passed through when set. |
| `timeout` | `180s` | Kill the CLI after this long. |
| `max-output-bytes` | `1048576` | Larger output is rejected, not parsed. |
| `max-error-bytes` | `65536` | How much stderr is kept for the error message. |

**Troubleshooting.**

- *`requel.ai.provider=cli requires requel.ai.cli.command` at startup:* pass
  `--requel.ai.cli.command="$(which claude)"` (an absolute path).
- *Run `FAILED` with "claude reported: … Not logged in · Please run /login":* run `claude`, type
  `/login`, sign in, then `/exit`. A logged-in desktop app does not log in the CLI. If
  it keeps its credentials somewhere that needs another environment variable (e.g.
  `CLAUDE_CONFIG_DIR`), add that name to `requel.ai.cli.env`.
- *Run `FAILED` with an unknown-option error:* CLI flags change between releases. Check
  `claude --help` / `codex exec --help` and adjust `requel.ai.cli.args`.
- *Run `FAILED` with "timed out":* raise `requel.ai.cli.timeout`; a large context can take a few
  minutes.

---

## 11. What leaves the server: redaction and external providers

Every AI review builds a *context pack*: the entity's name and text, its human annotations and
related glossary terms. Before any provider sees it (#262):

- **Sensitive text is masked in place** with a typed placeholder, so the sentence still reads:
  `Mail [REDACTED:EMAIL] using [REDACTED:CREDENTIALS].` The default policy is deterministic
  pattern matching, with five categories:

  | Category | What it masks |
  | --- | --- |
  | `credentials` | API-key shapes (`sk-…`, `sk-ant-…`, `ghp_…`, `AKIA…`, `xox?-…`), bearer tokens, JWTs, PEM private-key blocks, the password in `scheme://user:password@host`, and the value in `password=` / `secret:` / `token=` / `api_key=` pairs |
  | `email` | email addresses |
  | `phone` | `+` international numbers, and US numbers written with separators |
  | `ssn` | US social security numbers (`###-##-####`, invalid ranges excluded) |
  | `card` | 13–19 digit card numbers that pass the Luhn check |

  Names are masked as well as text.
- **Usernames never leave.** Annotation authors appear as `assistant`, `user-1`, `user-2`, …,
  numbered within the pack.
- **The run records what was masked**: `assistant_runs.redaction_count` and
  `redaction_categories`.

**External providers.** `cli`, `openai`, `anthropic`, and `openai-compat` pointed anywhere except
this machine (`localhost`, `127.*`, `::1`, `host.docker.internal`) are *remote*. A remote provider
sends nothing unless the request says the project allows it; a request without that flag is refused
too. A refused review fails with "Project … does not allow sending its text to an external AI
provider", and no request is made.

**Per-project settings.** On the *Data handling* tab of *Assistants*, one of the *Project tools* on
the project overview, or via the `EditProjectDataHandlingSetting` command (`Project[Edit]`). Every setting is on until
switched off:

| Key | On means |
| --- | --- |
| `egress.external` | project text may be sent to a remote provider |
| `redaction.credentials` … `redaction.card` | that category is masked |

Read them with `GET /api/projects/{name}/data-handling`. They are not carried in project XML export
or import.

> **Detecting PII with AI is no substitute.** Sending text to an external provider to ask whether it
> contains PII has already disclosed it. Detection belongs on a local provider or a deterministic
> policy; this policy is the deterministic half.

**Policies and PII (#265).** A *policy* is a definition whose rule runs across entity types. Every
applicable policy runs in one composed call beside the review (section 11a). A PII-detection policy
is expressible, but on a remote provider it would disclose the PII it looks for. Mark it
`"localOnly": true`; it is then left out of the pass whenever the active provider is remote. The run
summary says so, and the other policies still run.

How that differs from `egress.external`:

| | Off / true means |
| --- | --- |
| `egress.external` (project) | nothing from this project goes to a remote provider, review or policy |
| `localOnly` (policy definition) | this one policy never goes to a remote provider, even when the project allows remote calls |

A local provider is `openai-compat` pointed at this machine, e.g. Ollama (section 4).

---

## 11a. Policies: cross-cutting checks

A review definition checks one entity type. A *policy* (`kind: POLICY`, task `POLICY_REVIEW`)
applies one rule across types; an empty `scope` means every reviewable type.

- **One request, two calls at most.** `POST /api/ai/reviews` runs the review and, when a policy
  applies to the entity, the policy pass. Every applicable policy goes into **one** provider call.
  Each finding names the policy that raised it, and the UI tags it "Policy: <name>".
- **Read it** with `GET /api/ai/reviews?entityType=&entityId=&taskType=POLICY_REVIEW`.
- **Switch a policy off** per project under *AI review and policies* on the Assistants page
  (`/projects/<name>/assistants`).
- **A ceiling.** `requel.ai.policies.max-composed` (default 8) caps how many policies one pass may
  carry. Over it, the run fails with a message naming the limit; no rule is silently dropped.
- **Bundled:** `ai-policy-terminology` flags an alternate glossary name used where the glossary has
  a canonical term (`NON_CANONICAL_TERM`), and a term used against its definition
  (`CONFLICTING_USAGE`). It reads the `project-glossary` context: every term with its alternates.

## 11b. Consistency reviews: findings about relationships

Reviews and policies look at one entity. A *consistency review* looks across a set of entities for
problems between them: two requirements that can't both hold, a word used two ways, two names for
one role, a parent no child can satisfy, a duplicate at a different level, an unstated ordering.

The API, the properties and the definitions call it a *corpus* run.

- **Run it by hand** on the Consistency review page (`/projects/<name>/consistency-review`): from
  *Project tools* on the project overview for the whole project, or *Review consistency* on the
  page of a goal or a use case for what hangs from it. It never runs after an edit. The page shows
  the items a review covers before it starts, and says why an AI review can't run.
- **Who can.** Reading needs access to the project. Running one writes issues, so it needs the
  `Annotation[Edit]` stakeholder permission.
- **By API:** `POST /api/ai/corpus?projectId=&set=&rootId=&mode=` answers 202 with the `runId`.
  - `set`: `PROJECT` (default), `GOAL` (a goal, the goals its relations reach, and the items that
    refer to any of them) or `USE_CASE` (a use case, its scenarios and steps, and its primary
    actor). `rootId` is the goal's or use case's key (`GO-7Q2K9M`) or id.
  - `mode`: `CANDIDATES` is *Scan wording*, which uses no AI. `ANALYSIS` is *Review with AI*:
    one provider call per run, under the same data-handling rules as reviews (section 11).
  - `GET /api/ai/corpus/runs/{runId}?projectId=` reads that run, with every issue it reported as
    the issue is now. `/runs/latest` takes the parameters of the `POST` and reads the newest run
    of that set and mode, or 204 when there is none. `/scope` lists the items a run would
    compare, and `/availability?projectId=&set=` says whether an AI review can run.
  - `GET /api/ai/corpus` with the same parameters still reads the latest run and its findings.
- **Scan wording** compares wording across the set: TF-IDF with dictionary synonyms. It flags a
  *possible conflict* when two similar entities differ in a number for the same unit, take
  opposite sides of a verb (must / must not), or use opposite adjectives about the same thing. It
  flags a *possible overlap* when two entities that could repeat each other read alike. Both are
  advisory.
- **Review with AI** sends an index of the set (each entity's name, the start of its text, and
  its links) and the finder's candidate pairs in full. The model judges each pair and may raise
  others the index shows. Its findings replace the scan's issues on the pairs it judged.
- **One issue on every participant.** A relationship is one issue, shown on each entity it names,
  with "Also on: …" links to the others. Editing any of them marks it stale on all of them. A
  re-run reuses the issue, and a run over a goal or use case never retires what a project run
  found elsewhere.
- **A hard budget.** `requel.ai.corpus.max-input-chars` (default 60000). A set whose index alone
  is over it is refused, with the size named; review a goal or use case instead, or raise the
  limit. Candidate pairs that don't fit are left out in rank order, and the run says
  "Partial: sent N of M candidate pairs".

| Property | Default | What |
|---|---|---|
| `requel.ai.corpus.max-input-chars` | 60000 | the input budget of one AI review |
| `requel.ai.corpus.index-text-chars` | 240 | how much of each entity's text the index carries |
| `requel.ai.corpus.candidate-overlap-threshold` | 0.25 | similarity at which a pair is sent to the model |
| `requel.corpus.finder.overlap-threshold` | 0.35 | similarity at which the scan raises an overlap |
| `requel.corpus.finder.conflict-threshold` | 0.20 | similarity at which a hint makes a possible conflict |
| `requel.corpus.finder.synonym-weight` | 0.5 | how much a dictionary synonym counts |

The bundled definition is `ai-corpus-relationships` (`kind: CORPUS`, task `CORPUS_REVIEW`); a
project can switch it off under *Consistency review* on the Assistants page. The thresholds come from
tuning on the eval fixture and a real project (`doc/work/2.0/266-tuning-log.md`).

## 11c. Project-authored definitions

Every review, policy and consistency review is a *definition*: instructions, a scope, the context it
reads and the finding types it may report. Bundled definitions ship with Requel. A project can
customize them and add its own.

- **The permission.** Authoring needs the `AssistantDefinition[Edit]` stakeholder permission
  ("AI definitions" in the stakeholder editor). It gates both reading and writing a project's
  definitions.
  - A project's creator gets it.
  - On upgrade, everyone who holds `Project[Edit]` is given it.
  - An administrator is not exempt: grant it on the project.
- **Where.** *Assistants* in the project overview's *Project tools*, then the *AI definitions* tab
  (`/projects/<name>/assistants?tab=definitions`; the older `/projects/<name>/definitions` leads
  there). It lists every definition in effect with:
  - where it came from (bundled, the organization, an override of either, or the project's own);
  - its version, and whether the one below an override has moved on;
  - what it covers, and whether the project has it on.
- **Customize** copies a bundled definition into the project. The copy runs there instead of the
  bundled one and records the bundled version it came from. When a newer bundled version ships,
  the copy says so. Revert, then customize again, to start from the newer one; there is no merge.
- **Compare** shows a copy beside the definition that would apply if it were reverted, with the
  words and settings that differ marked. That isn't always the one that was copied: once the
  organization customizes a definition, a project's copy of the bundled one reverts to the
  organization's.
- **Revert** drops the copy, so the definition below it applies again.
- **New definition** creates the project's own review, policy or consistency review.
  - The kind fixes its task and output format.
  - Its key is 3 to 80 lowercase letters, digits or hyphens. It can't be a bundled key or a
    built-in assistant's id.
  - A project may own at most `requel.ai.definitions.max-per-project` (default 50).
- **Switching on and off** is on the page's *Project checks* tab. A project's own definitions appear
  there too.
- **Every write is checked on the server, not just in the page.** The editor shows each refused
  rule against its field:
  - instructions within the input cap;
  - known entity types and context;
  - a finding vocabulary;
  - no two definitions covering the same type for one task.
- **Concurrent edits.** A change made over someone else's newer one is refused ("someone else
  changed this definition").
- **Each run records** the definitions it used, with their versions and sources. The review read
  returns them as `definitionKeys`, `definitionVersions` and `definitionSources`.
- **The API.**
  - `GET /api/projects/{name}/definitions` lists the definitions.
  - `GET /api/projects/{name}/definitions/{key}` returns one, with the baseline it was copied from
    (`bundled`) and what a revert would bring back (`revertsTo`).
  - The writes are the commands `CreateAssistantDefinition`, `EditAssistantDefinition`,
    `ForkAssistantDefinition`, `RevertAssistantDefinition` and `DeleteAssistantDefinition`.
  - The command gateway (API tokens, MCP) does not offer them.

**The risk, plainly.** A definition is prompt text a project member controls. Requel still checks
what comes back:

- The output format is fixed and validated. A definition that leads the model astray fails the run
  with no annotations.
- Findings land only on the entities a run analyzed.
- A definition can't name code to run.
- The input cap and the project's data-handling settings (section 11) still apply.

What a badly written definition *can* do is raise misleading issues in its own project. Grant the
permission accordingly.

### Organization definitions (#370)

An organization's definitions sit between the bundled ones and a project's own. Each key is
resolved bottom up, each layer overriding the one below: bundled, then the project's organization's,
then the project's.

- **Who.** Only a SystemAdmin reads and writes them, at *Admin → Organizations*
  (`/organizations`, then an organization's *AI definitions*). It is the same list and editor as a
  project's.
- **Customize** in an organization copies a bundled definition; **Revert** restores the bundled
  one; **New definition** adds an organization-only key. A key one of the organization's projects
  already has as its own can't be created there (the error names the projects); rename theirs
  first.
- **Defaults, not locks.** A project sees the organization's definitions as *Organization* and can
  customize or switch each one off like a bundled one. A project's customization copies the
  organization's definition when there is one, else the bundled one. Reverting it brings back
  whatever is below it then: the organization's if there is one now, even when the copy was made
  from the bundled one. The list names that version when it is newer or from another layer than the
  one copied ("Organization v4 available").
- **Deleting** an organization's own definition leaves projects that customized it with their
  copies, now their own.
- **Which projects.** The project's organization, set in the project wizard or the project editor.
  Moving a project to another organization changes what it resolves on the next run.
- **Limits.** An organization may own at most `requel.ai.definitions.max-per-organization`
  (default: the per-project limit).
- **Runs** record the source `ORGANIZATION` and its version.
- **The API.**
  - `GET /api/admin/organizations/{name}/definitions[/{key}]` read them.
  - The five definition commands take `organizationName` in place of `projectName`.
  - A project's `GET .../definitions/{key}` returns the organization's definition as the baseline
    of a copy made from it.

## 11d. Document import: requirements from a document

An *import* reads a document and extracts candidate requirements from it: goals, stories, actors,
use cases with the steps of their main scenario, and glossary terms. The user reviews them, and
only the accepted ones are created (#503).

- **Start it.** *Import from a document* on the project overview (choose a `.md`, `.txt`, `.docx` or `.pdf`
  file, or paste the text with a source title, then *Extract requirements*; #619), or *Idea or document* in
  the New project wizard; the `StartDocumentImport` command or MCP tool (pasted
  text, or a `.docx` or PDF as `contentBase64`); or
  `requel import start --project P --file spec.docx [--title T] [--wait]`. A file is also
  accepted as the multipart `file` part of `POST /api/commands/StartDocumentImport`. It needs Edit
  on the project.
- **The title matches a revision to its document.** The web app suggests the file's name without its
  extension (#619), or with it for a document first imported that way. The CLI and a file sent without a
  `sourceTitle` still use the whole file name, so give `--title` when one document is imported both ways.
- **Word and PDF (#563)** are read into Markdown before anything else, and only once the import
  can run. A `.docx` keeps its headings (the built-in *Title* and *Heading 1-6* styles; a heading
  formatted by hand comes through as a paragraph), bulleted and numbered lists and tables;
  headers, footers, comments, footnotes, deleted text and images are left out. A PDF is read page
  by page in reading order (a multi-column layout may interleave); a line at the top or bottom of
  at least half the pages, and at least 3, ignoring its digits, is a running header, footer or
  page number and is dropped. Refused with a message: a scanned PDF (fewer than 20 characters of
  text a page), a PDF that needs a password to open (one with only printing or copying
  restrictions is read), a password-protected `.docx`, a Word 97-2003 `.doc` (save it as
  `.docx`), and a `.docx` that inflates more than 100 times or past 100 MB an entry (a zip bomb).
  The session keeps the uploaded media type and file name; its text is the Markdown read from the
  file, which is what candidates' excerpts are checked against.
- **The extraction** runs in the background on the assistant run worker: one provider call per
  piece of the document. A document longer than `requel.import.max-chunk-chars` is split at its
  Markdown headings. The model gets the names the project already has, so it reuses them, and
  copies the document's words for each candidate; a candidate whose words aren't in the document
  is flagged. The same data-handling rules as reviews apply (section 11): with a remote provider
  and `egress.external` off, the import is refused before any call, and the redaction settings
  apply to the text.
- **Review.** `getImportSession` (or the review page) lists the candidates. A candidate named like
  an existing entity of its type is matched to it and shown as an update, with what the entity has now
  beside what is proposed: its text, and for a story or use case its primary actor, its type and its steps
  (`matchedPayload`). `DecideImportCandidates` accepts, rejects, or accepts with an edited payload.
- **Apply.** `ApplyDocumentImport` runs each accepted candidate through `UpsertFromSource`, as
  source system `document` with the session's title as the external id, actors and terms first,
  then goals, stories and use cases, then the goals and actors each story and use case names. A
  re-import under the same title updates what changed and leaves the rest; an entity edited in
  Requel since is a conflict, with an issue carrying the new wording, and the import is kept until
  it is resolved. Each candidate is authorized on its own: one the user can't edit is `REFUSED`
  and the rest apply. Otherwise the import is deleted once applied.
- **An entity this document didn't create (#718),** because it was written in Requel or came from another
  document, is linked to the document and then updated, in one transaction: if the update is refused or
  fails, there is no link either. From then on it is like any other entity from the document. One that
  already has the candidate's content is only linked, and counts as unchanged. An update changes only what
  the candidate has: one without a primary actor or steps leaves those.
- **A use case's steps (#718).** Replacing steps deletes the ones that are gone from the list, with what is
  on them, so an update replaces only steps that came from the same part of the same document. A use case
  that has no steps gets the document's. The steps stay, and the rest is updated, when:
  - they were written in Requel, or came from another document;
  - one that would go has a note or an issue from a person, or an assistant's issue that a person worked on
    (resolved it, or added a position or an argument). An assistant's untouched issue doesn't count;
  - one of them was made into a scenario with steps of its own;
  - another use case or scenario uses the same scenario.

  The candidate says so before the apply (`stepsKept`, and `stepsNote` with the reason), and its outcome says
  it again.
- **Steps that changed since the last import (#718)** are a conflict, as a changed text is: the wording of a
  step, who does it, or its type. That includes steps written in a use case that the document first gave
  without any. For steps that were last written by a release before 2.4, only a change of the wording is
  noticed, until an import writes them again.
- **Apply some, keep the rest (#619).** With `keepRemaining: true`, `ApplyDocumentImport` also keeps the
  import while a candidate is still to review, or was refused or failed. The applied ones become `APPLIED`:
  they can't be decided again and a later apply leaves them alone. The import stays `READY` while there is
  something to review, and is `APPLIED` when only candidates to resolve are left. One that would change
  nothing, or was rejected, doesn't keep it. The review page sends it for documents and ideas; without it,
  and for a proposed model, the import ends as before.
- **Abandoned imports** are deleted after `requel.import.retention-days` without a change.

| Property | Default | What |
|---|---|---|
| `requel.import.max-text-chars` | 200000 | the longest document; a longer one is refused, not cut |
| `requel.import.max-upload-bytes` | 10485760 | the largest uploaded file, or decoded `contentBase64` |
| `requel.import.max-chunk-chars` | 24000 | the longest piece sent in one provider call |
| `requel.import.retention-days` | 14 | how long an untouched import is kept |
| `requel.import.retention.cron` | `0 43 3 * * *` | when the clean-up runs |

The bundled definition is `ai-extract-requirements` (`kind: EXTRACT`, task
`REQUIREMENTS_EXTRACT`, output schema `RequirementsExtractOutput` v1). Its vocabulary is the entity
types it extracts; a project can fork it to change the instructions or drop a type. OCR, `.doc`,
`.odt`, `.rtf`, HTML, `.pptx` and spreadsheets aren't read.

## 11e. Drafting requirements from an idea

A *proposal* is an import whose source is a rough idea, not a document: a few sentences on who a
project is for and what they need. The model drafts the goals, stories, actors, use cases and
glossary terms the idea implies, and the user reviews them exactly as for a document (#511).

- **Start it.** *Expand from an idea* on the project overview (the Import page's *From an idea* tab,
  `/projects/{name}/imports?mode=idea`); *Idea or document* in the New project wizard, whose last button
  creates the project and then starts the draft, titled with the project's name; `StartDocumentImport` with
  `"mode": "PROPOSE"`; or `requel import start --project P --file idea.txt --mode propose`.
- **Quoted or inferred.** Each candidate either quotes the idea's words (checked like a
  document's) or comes back with an empty excerpt and the *assumption* it rests on. The review page
  and `getImportSession` mark those `inferred` with the assumption, and `requel import show` prints
  `[inferred]` and an `assumes:` line, so a guess is never mistaken for something the user said.
- **Apply** is the same as for a document, with source system `idea`: the drafted entities link to
  the idea's title, and drafting again under the same title updates them.
- **Availability** follows the same rules as a document import, per mode:
  `GET /api/projects/{name}/imports/availability?mode=PROPOSE` for a project, and
  `GET /api/imports/availability?mode=PROPOSE` for one not created yet (server settings and the
  bundled definitions only; with `requel.ai.project-allowlist` set a new project is never on it,
  so the wizard says the source is unavailable). The wizard gives the reason and leaves the other
  starting points usable. If the draft can't start once the project exists, the project is kept and the
  wizard shows the reason, with the idea still there to change and retry (#619).

The bundled definition is `ai-propose-requirements` (`kind: PROPOSE`, task
`REQUIREMENTS_PROPOSE`, output schema `RequirementsProposeOutput` v1, which adds `assumption` to
each candidate). It uses the same limits, chunking, context providers and data-handling rules as
`ai-extract-requirements`, and a project can fork it the same way.

## 11f. Proposing a C4 model from the requirements

A *model proposal* is an import whose source is the project's own requirements (#587). The AI
proposes the systems, containers and relationships of a C4 model. Each comes with a reason, the
keys of the requirements it comes from, and what it invented. You review the proposal on the same
screen as a document import.

- **Start it.**
  - The Model page's **Propose a model** button. If proposing can't run here, it says why.
  - `StartDocumentImport` with `"mode": "MODEL"` and no text.
  - `requel import start --project P --mode model`, with no file.

  A project needs at least one use case.
- **What it reads.** At the start, the server lists the requirements as Markdown, each with its key:
  - the actors;
  - the use cases, with their actors, goals and steps (who acts in each);
  - the goals tagged `constraint`;
  - the glossary;
  - the model the project already has.

  That list is the session's text, so the run and the review see the same snapshot.
- **Derived or invented.** A candidate lists in `invented` what no requirement states: `element`
  (nothing names it) or `technology` (the AI chose it). The review marks both. A cited key that
  isn't in the requirements is flagged, as an unfound excerpt is for a document.
- **Apply**, with source system `model`:
  - Systems go first, then containers, then relationships. A container's system, a relationship's
    ends and its use cases are found by name.
  - A relationship whose end isn't in the project fails with a message, and the rest still apply.
  - An element or relationship the project already has is linked to the proposal and left as it is.
  - Each created or updated entity gets a note with the reason, the cited keys and what was invented.
- **Availability:** `GET /api/projects/{name}/imports/availability?mode=MODEL`.

The bundled definition is `ai-propose-model`: `kind: PROPOSE`, task `MODEL_PROPOSE`, output schema
`ModelProposeOutput` v1, context providers `model-requirements` and `import-existing-names`. A
`PROPOSE` definition serves either `REQUIREMENTS_PROPOSE` with `RequirementsProposeOutput` or
`MODEL_PROPOSE` with `ModelProposeOutput`. It proposes systems and containers only; components are
left to people.

## 12. Measuring review quality

`scripts/ai-eval/` holds a fixture project of deliberately flawed (and deliberately clean)
entities, the findings a competent reviewer should raise on each, and `score.py`, which reviews
every fixture entity a few times through the API and reports per-type hit rate, spurious findings
and failures. `score.py --corpus` scores the consistency review instead (section 11b). Use it to check a prompt or provider change against the recorded baseline
(`doc/work/2.0/355-ai-eval-baseline.md`). See `scripts/ai-eval/README.md`.

`restructure.py`, in the same directory, measures something else: how well a model rewrites a poorly
written requirements document so that it can be imported. Requel doesn't have that step; it is a trial
for #709.

---

## Related documentation

- `doc/work/2.0/43-phase-5-plan.md` — implementation plan and exit criteria for the AI assistant.
- `doc/work/2.0/ai-assistance-plan.md` — overall AI‑assistance architecture (provider layer, context packs).
- `doc/architecture/AUTH_ARCH.md` — how `/api/**` authorization works.
