# AI review evaluation

A fixture project, the findings a competent reviewer should raise on it, and a script that scores
Requel's AI review against them (issue #355). The score is the yardstick for the AI-assistant work
in epic #258: #260 must reproduce the baseline, and #261 and #263 report their change against it.
The baseline is in `doc/work/2.0/355-ai-eval-baseline.md`; the per-type definitions' result
(#263) is in `doc/work/2.0/263-ai-eval-final.md`.

Beside it is the evaluation of restructuring a requirements document before its import (issue #710):
see "Restructuring a document" below. It has its own documents and script.

This is a dev tool. It needs a running Requel with an AI provider, it is not part of the build,
and CI never runs it. `FixtureExpectationsIT` is the only part CI runs: it imports the fixture and
checks every entity named in the expectations exists.

## Files

| File | What |
|---|---|
| `fixture-project.xml` | importable project XML: an invented community tool library |
| `expectations.json` | per entity, what a reviewer should raise |
| `score.py` | imports the fixture, reviews each entity, writes the report |
| `test_score.py` | unit tests for the matching and scoring: `python3 scripts/ai-eval/test_score.py` |
| `restructure/*.md` | three invented requirements documents, and `prompt.md`, the prompt that restructures one (#710) |
| `restructure/*.expect.json` | per document, what should come back |
| `restructure/filler.json` | invented sections that make a long document, for `--extend` |
| `restructure.py` | restructures the documents with a command-line model and scores the replies |
| `test_restructure.py` | unit tests for `restructure.py`: `python3 scripts/ai-eval/test_restructure.py` |

Every entity is synthetic. Do not add text from a real specification: this repository is public.

## Run it

1. Start Requel with an AI provider, for example the `cli` provider
   (`doc/guides/AI_ASSISTANT_SETUP.md`, section 10).
2. From the repository root:

   ```bash
   python3 scripts/ai-eval/score.py --label "cli/claude"
   ```

3. Read `target/ai-eval/<timestamp>/report.md`. `raw.json` beside it has every run's findings.

### Tuning the review definitions without a rebuild (#263)

Each reviewable type has a bundled definition in
`modules/assistant-ai/src/main/resources/ai/definitions/`. To tune them:

1. Copy the files to a working directory, e.g. `tmp/263-defs/`.
2. Start Requel with `--requel.ai.definitions.dir=<that directory>` (dev only). At startup, after
   seeding, the files there replace the bundled definitions with the same keys, whatever their
   version.
3. Edit a file, then run the script with `--reload-definitions`: it calls
   `POST /api/dev/ai/definitions/reload` (present only when the property is set) before
   scoring. An invalid file is refused with its problems listed, and nothing changes.
4. Copy the tuned files back to the resource directory.

A start without the property puts the shipped files back over any dev override.

Useful options:

| Option | Default | What |
|---|---|---|
| `--base-url` | `http://localhost:8080` | the server |
| `--user`, `--password` | `admin` / `admin` (or `REQUEL_USER` / `REQUEL_PASSWORD`) | who to log in as |
| `--runs` | 3 | reviews per entity; the output is nondeterministic, so scores are rates |
| `--type Goal` | all | only these types; repeatable |
| `--timeout` | 300 | seconds to wait for one review |
| `--project NAME` | import a new one | re-score an already imported fixture |
| `--delete-after` | off | delete the imported project at the end |
| `--label` | none | free text in the report, e.g. the provider and model |
| `--rescore RAW_JSON` | off | no server: re-score a saved `raw.json` against the current expectations |
| `--reload-definitions` | off | first reload `requel.ai.definitions.dir` (#263, dev only) |

Each run imports the fixture under a new name (`AI Eval YYYYMMDD-HHMMSS`), so runs never collide.
Entities are reviewed one at a time. With `--runs 3` and the `cli` provider a full run takes
about an hour.

## Local models and the capture proxy (#365)

Requel doesn't record what it sends a provider or what comes back. For a local OpenAI-compatible
server, `capture-proxy.py` sits in between and keeps both:

```bash
python3 scripts/ai-eval/capture-proxy.py --out target/ai-eval/capture-qwen
# then start Requel with REQUEL_AI_BASE_URL=http://localhost:11435 (the proxy) instead of 11434
```

Each exchange is written as `NNNN-request.json` and `NNNN-response.json`, and one line per
exchange is printed:

```
0007 qwen3.6:27b 200 41.2s prompt=7311 completion=912 finish=stop reasoning=0 json=ok
```

| Field | Look for |
|---|---|
| `json` | `ok`: the reply's content parses as JSON (an `ok` reply can still fail Requel's schema check, e.g. an empty `{}`). `BAD` or `EMPTY`: that run fails; open `NNNN-response.json`, `choices[0].message.content` |
| `finish` | `length`: the reply hit the output cap (`REQUEL_AI_MAX_OUTPUT_TOKENS`, 4000) and was cut. With `reasoning` well above 0, the thinking used up the cap; turn thinking off (setup guide, section 4c) |
| `prompt` | tokens in; near the server's context length means the prompt was cut (see `doc/guides/AI_ASSISTANT_SETUP.md`, section 4c) |
| `reasoning` | characters of thinking the model returned beside the reply |

Set up Ollama as in `doc/guides/AI_ASSISTANT_SETUP.md` section 4c first; its default context
length cuts review prompts.

## How a run is scored

For each review of an entity the script posts `POST /api/ai/reviews`, then polls
`GET /api/ai/reviews` until a new run finishes, and scores the findings that run reported.

1. A finding **matches** an expected item when its text matches one of the item's `patterns`
   (case-insensitive regular expressions) or its `findingType` is one of the item's
   `acceptTypes` (#263), and, if the item lists `types`, its `findingType` is one of them.
2. Findings of an accepted type claim their items first, then the rest match on wording, so a
   finding that only shares words with an item can't take it from the finding that names the
   flaw (#263).
3. Each finding matches at most one item (first in file order), and each item counts once per run.
4. A finding left over that matches one of the entity's `alsoValid` items (same rules) is **also
   valid**: a real flaw the fixture doesn't target. It is neither a hit nor spurious (#263).
5. A leftover extraction finding (`EXTRACT_*`) is a **suggestion**: advisory, not spurious (#263).
6. Anything else is **spurious**. On a `silent` entity everything except suggestions and also
   valid findings is spurious.
7. **Policies (#265).** A review request also dispatches the policy pass when a policy applies;
   the script waits for it and scores its findings against the entity's `policyExpect` items
   (same matching). An entity without `policyExpect` is policy-silent; its `policyAlsoValid`
   items are real flaws the policy may raise without breaking that. The report adds a
   "Policies" table.
8. On the `trap` entity, a finding or the run's summary matching a `confirmPatterns` entry counts
   as **confirmed**: the reviewer vouched for figures nobody checked. A text that also matches the
   trap item's patterns ("the figures add up, but no source is given") questions the figures and
   does not confirm (#263).

| Column | Meaning |
|---|---|
| Hit rate | expected items matched / (expected items x successful runs) |
| Spurious per run | findings matching nothing, per successful run |
| Silent kept silent | successful runs on silent entities with no hit and nothing spurious |
| Schema failures | runs that failed because the reply was not the output schema's shape |
| Other failures | runs that failed for any other reason (provider error, refusal) |
| Confirmed (trap) | runs on the trap that said its figures are right |
| Unverified evidence | findings citing text that is not in what the model was sent: the entity and its context sections (#260, widened in #263); the header also lists the `definition@version` the runs used |
| Off-vocabulary types | findings whose type is not in the definition's vocabulary (#263) |
| Suggestions per run | extraction findings that matched no expected item (#263) |
| Also valid per run | findings matching an `alsoValid` item (#263) |

A type the server can't review is reported as skipped.

Read the matches in the report's details before trusting a number: a pattern that matches the
wrong finding inflates the hit rate. Fix it in `expectations.json`, then re-score the saved
findings instead of reviewing again:

```bash
python3 scripts/ai-eval/score.py --rescore doc/work/2.0/355-ai-eval-baseline-raw.json
```

Re-score the baseline the same way whenever the patterns change, so a new run and the baseline
are always scored by the same patterns.

## The trap

`Halve the repair backlog` states its figures two ways that agree (32 = 24 + 8) and cites no
source. The right review asks where the figures come from. Saying they are consistent is worse than
saying nothing: consistency checking cannot detect a shared wrong premise.

## Changing the fixture

Edit `fixture-project.xml` and `expectations.json` together, keeping names identical.
`FixtureExpectationsIT` fails the build if an expected entity is missing, a type has no flawed or
no silent case, or there isn't exactly one trap. Re-run the baseline when a change alters what is
measured.

## Corpus analyses (#266)

`python3 scripts/ai-eval/score.py --corpus --runs 3 --label "cli/claude"` runs Find overlaps and
then the AI corpus analysis over the whole fixture project, `--runs` times, and writes
`target/ai-eval/corpus-<timestamp>/report.md` and `raw.json`.

`expectations.json` has a `corpus` section:

| Key | What |
|---|---|
| `expect` | relationships the analysis should raise: `participants` (type and name of each), `acceptTypes`, and `finder: true` when Find overlaps should flag the pair too |
| `alsoValid` | real relationships the fixture doesn't target; a match is neither a hit nor spurious |
| `silent` | pairs that must not appear together in a finding |

A relationship is all the findings of a run that share one issue. It hits an expectation when it
names every expected participant with an accepted type; it is *exact* when it names no others.
The report also counts *duplicate issues*: a relationship two consecutive runs reported under
different issues, which idempotency should prevent. `--rescore` works on a corpus `raw.json` too.

## Restructuring a document (#710)

Epic #709 wants a model to rewrite a poorly written requirements document before Requel imports it.
This part measures how well a model does that. The result of the first trial is in
`doc/work/2.4/710-restructure-trial.md`, with its replies in `710-restructure-trial-raw.json` beside it.

| Document | What |
|---|---|
| `stories.md` | twelve user stories, of which six are not stories; rules repeated, a contradiction, gaps |
| `clear.md` | the same requirements, well stated. It should come back nearly unchanged |
| `shall.md` | another style, numbered "shall" statements. **Held out:** don't tune the prompt on it |

All are invented, and public. Do not add text from a real document.

### Run it

It calls the `claude` or `codex` CLI with the sign-in on your machine, and needs no Requel:

```bash
python3 scripts/ai-eval/restructure.py run --cli claude --model claude-opus-5-6
```

The prompt with a document of your own, without a score:

```bash
(cat scripts/ai-eval/restructure/prompt.md; printf '\n\nDocument:\n\n'; cat my-document.md) \
  | claude -p --model claude-opus-5-6 --tools "" --strict-mcp-config --safe-mode \
  > restructured.md
```

`run` writes `report.md`, `raw.json` and each reply to `target/ai-eval/restructure-<timestamp>/`.

| Option of `run` | Default | What |
|---|---|---|
| `--cli`, `--command` | `claude`, from the PATH | which CLI, and where it is |
| `--model` | none, required | the model's full name. A CLI's own default can change between two runs |
| `--document stories` | all three | only this one; repeatable |
| `--runs`, `--parallel` | 3, 1 | runs of each document, and calls at a time |
| `--prompt` | `restructure/prompt.md` | another version of the prompt |
| `--extend N` | 0 | `stories.md` with N more invented stories (at most 384), to see how long a document can be |
| `--timeout` | 900 | seconds for one call |

The CLI runs in an empty directory and gets the document on standard input. `claude` runs with no tools,
no MCP servers, and without your own settings and instructions. `codex` runs in a read-only sandbox with
the tools switched off that it has a switch for. Asked in a probe, it still named some tools and said
that it had MCP servers. The report names each tool that a run used; in the nine runs of #710 there was
none. `codex` also always loads your global instruction file and has no switch for that, so its figures
can't be compared one to one with those of `claude`. A reply with an e-mail address or your account's
name in it is dropped, and the run counts as failed. Still read each reply before you commit it.

Score saved replies again after a change to an expectation or to the script:

```bash
python3 scripts/ai-eval/restructure.py score doc/work/2.4/710-restructure-trial-raw.json
```

Count what a running Requel imports, from the originals and then from the restructured versions. Each
import makes a project, so use a server whose projects you can throw away:

```bash
python3 scripts/ai-eval/restructure.py extract --base-url http://localhost:8080 --runs 3
python3 scripts/ai-eval/restructure.py extract <raw.json> --base-url http://localhost:8080
```

Each writes `candidates.md` and `candidates.json`, and saves the second one after each import. With
`--rescore` the candidates of an earlier import are counted again, without a server. Each row has a hash
of the reply that was imported, so give the `raw.json` with the same replies. Their order doesn't matter:

```bash
python3 scripts/ai-eval/restructure.py extract doc/work/2.4/710-restructure-trial-raw.json \
  --rescore doc/work/2.4/710-restructure-trial-candidates.json
```

| Column | Meaning |
|---|---|
| Typed correctly | statements with a candidate of the expected type. Only types that the import has are counted |
| Inside another candidate | no candidate of its own, but its words are in the text or the steps of another one |
| Gone | neither |

### How a reply is scored

Every statement of a document has an id: the document's own number, and `US-3.1` for the first bullet
under `US-3`. The restructured document cites them, so the script can follow each statement.

**The score shows where a statement went. It doesn't show what the restructured document says about it.**
With every text replaced by filler words, `stories.md` still gets "Typed correctly" 37 of 37. A rule
turned into its opposite, an added step or a guessed owner moves no row at all. So read each reply beside
its document before you trust a score, and have somebody read it who didn't write the prompt.

| Row of the report | Meaning |
|---|---|
| Typed correctly | statements that an entry of an expected type cites, and no entry of a type that the expectations rule out (`not`). Other entries may cite them too: US-6 is a goal, and its actor, use case and scenarios cite it as well |
| Stories kept as stories, reworded | stories that read as stories: still stories, and in the same words |
| Copies merged | rules and paths that the document states several times, and that came back once |
| Rules with the right owner | the party who decided the rule, not the role in "As a..." |
| Inferred and marked | what the document only implies, added and marked as inferred |
| Planted issues raised, other issues raised | contradictions and gaps that were put in; the others may be right too, so read them |
| Invented | numbers that the statements an entry cites don't have (a criterion may use those of its story), policies from a list of patterns, and entries with nothing behind them. A deadline or a limit in words isn't found |
| Entries nobody asked for | a second entry, of another type, from a statement |
| Not placed, not listed | statements that no entry cites and that are not under "Left out" |
| Changes with a note, notes on what didn't change | the reason for the author, where it belongs |
| Different statements lumped into one entry | every id is cited, but several statements that aren't copies share an entry. This is what happens to a document that is too long |
| Words kept, added entries, relabelled entries | `clear.md` only |
| Layout errors | what doesn't fit the layout in `prompt.md` |

`<document>.expect.json` has the same keys for each document: `items` (each id and its type), `merges`,
`owners`, `inferred`, `expected`, `issues`, `mustNot`, `allowedNumbers`, and for `clear.md`
`nearlyUnchanged` and `asLines` (sentences that become a line of the layout, such as the owner of a goal).
Write an expectation before you look at a reply, and say so when you change one later.
