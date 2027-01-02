# #710 Import: evaluation documents and a prompt trial for restructuring: plan

- **Issue:** https://github.com/rreganjr/Requel/issues/710, phase 1 of the epic #709
  ([709-restructure-import-epic.md](709-restructure-import-epic.md))
- **Branch:** `710-restructure-trial`, from `release/2.4` at `630bfc97`
- **Changes:** `scripts/ai-eval/**` and documents. Nothing under `modules/` or `requel-angular/`.

## Summary

The epic wants a model to rewrite a poorly written requirements document before Requel imports it. This
ticket finds out whether a model can do that well enough, before anything is built on it. It adds the
documents, what should come back from each, a prompt, and a script that runs and scores it. The answer is
in [710-restructure-trial.md](710-restructure-trial.md).

Who reads the result: #715 (built only if the result supports it), #721 and #722 (measured on the same
documents, with and without a domain).

## Review of the ticket

- Still needed. Nothing merged since it was filed changes it.
- Today's extraction on `release/2.4` has five candidate types: goal, story, actor, use case with one
  scenario, and glossary term. Stakeholders, other scenarios, open questions and notes have no candidate
  type yet (#711 to #714). Step 5 counts those apart from the ones it gets wrong.
- The issue leaves one thing to this review: whether one faulty document is enough. It isn't; see
  decision 1.

## Scope and decisions

1. **Three documents, not two.** The third is a faulty one in another style, numbered "shall" statements.
   The central rule of the epic is that the author's label is recorded and not trusted. With one faulty
   document of user stories, a prompt that only learned "a user story may be a goal" would score full
   marks. In the second style nearly everything carries the label of a rule, and the mistake to avoid is
   the opposite one: a story or a path written as a "shall".
2. **The third document is held out.** The prompt is changed only after looking at the first two. The
   "shall" document is run with the final prompt only, so its score says how the prompt does on a document
   it was not tuned on.
3. **The expectations are written before the first run,** with the bar for going on (below). A change to
   them after that is listed in the write-up with its reason.
4. **The prompt's own examples are about a swimming pool,** so no word of an evaluation document is in it.
   Three of them have the pattern of a statement in `stories.md`, though: the swimmer without a cap is built
   like US-2, the locker that isn't emptied like US-3.3, and the swimmer and the attendant at the gate like
   US-2.1 and US-8.1. So a full score on `stories.md` and `clear.md` proves less than it seems to. `shall.md`
   has no "As a..." and no "Given...", and was never used for tuning.
5. **Each statement has an id,** the document's own number, and `US-2.1` for the first bullet under `US-2`.
   The rewrite cites the ids, so a script can score it. That is also what lets #715 count what was placed.
6. **The rewrite is Markdown with one section for each type.** The layout is in the prompt, and a parser in
   the script reads it. What doesn't parse is reported as a layout error, not guessed.
7. **One script runs and scores,** `restructure.py`, with the standard library only, as `score.py`. Saved
   replies can be scored again without a run.
8. **The CLIs are called as Requel's `cli` provider calls them,** with the user's own instructions switched
   off on top: an allowlisted environment, an empty working directory, no tools, no MCP servers, the
   prompt on standard input. That is so for `claude`. `codex` has no switch for some of its tools. It
   named a few when a probe asked, and used none in the nine runs. Each reply is checked for an e-mail
   address and for the account's name before it is kept. `codex` always loads the user's global
   instruction file and has no switch for it, so it runs with that file loaded.
9. **The model is named in the command,** not left to the CLI's default. The default can change between two
   calls.
10. **`claude` is the one the prompt is tuned on. `codex` is the second opinion:** three runs of each
    document with the final prompt, nothing else. Its raw replies stay out of the repository.

## The documents

All three are about an invented tool library, with no real company, product or person.

| File | What | Statements with an id |
|---|---|---|
| `stories.md` | twelve user stories: six that are stories and six that are not | 37 |
| `clear.md` | the same requirements, well stated | 34 |
| `shall.md` | repairs and purchases, as numbered "shall" statements | 17 |

The faults in `stories.md`, each from the issue's list:

| Fault | Where |
|---|---|
| Rules written as user stories | US-2, US-4, US-6, US-8, US-10, US-12 |
| Criteria that are scenarios | every "Given ... when ... then" |
| A rule repeated in different words | US-2, US-8, US-11.3 |
| A rule whose owner is never named | US-2, US-4 |
| A role in a state | "a member with an overdue tool" |
| A role that is everyone | "any user" in US-12 |
| An outside system | the town's resident register, US-6 |
| A criterion that only points at another story | US-2.3, US-8.2 |
| A contradiction | a loan lasts 14 days (US-4) and three weeks (US-11.2) |
| A gap | "in time" in US-3.3, "fast" in US-12 |

## What an expectations file holds

`<document>.expect.json`, beside the document:

| Key | What |
|---|---|
| `items` | each id, the types it may come back as, the types it must not, and whether the label was wrong |
| `merges` | ids that state one thing, and so belong in one entry |
| `owners` | a rule, and who may and may not own it |
| `inferred` | what the document implies and must come back, marked as inferred |
| `issues` | the contradictions and gaps that must be raised |
| `expected` | entries with no id of their own: an actor, a term |
| `mustNot` | entries that must not appear, by type and pattern |
| `allowedNumbers` | numbers that are not in the document and are still right |
| `nearlyUnchanged` | for the well-written document: nothing added, nothing relabelled, wording kept |
| `asLines` | for the same document: sentences that become a line of the layout, and so aren't lost (added after the first run) |

## The bar for going on

Written before the first run. "Go" needs all of these in the final runs of a CLI:

| Measure | Bar |
|---|---|
| Statements typed correctly, `stories.md` and `shall.md` | 90% or more in each document |
| Stories that read as stories and stayed stories | all, in every run |
| The repeated rule is one goal | every run |
| Planted open issues raised | 90% or more |
| Invented numbers and policies | none |
| Statements neither placed nor listed as left out | 5% or less |
| `clear.md`: reclassified stories, added stakeholders | none |
| `clear.md`: statements that come back with the same type | 95% or more |

Below the bar on `shall.md` alone means "only for documents like the ones it was tuned on".

## Steps

1. This plan.
2. The documents and their expectations.
3. The prompt with the layout, the script, its tests.
4. Runs: `claude`, one for each of the first two documents in each round of the prompt, at most three
   rounds of changes. Then three for each of the three documents and each CLI with the final prompt.
5. A long document: `stories.md` with more invented sections, in growing lengths, until it stops working.
   The last section repeats a rule of the first page and contradicts another.
6. The rewrite and the original through today's extraction, in a Requel of its own, and the candidates
   counted.
7. The write-up, the raw results beside it, and the README.

## Test plan

- `python3 scripts/ai-eval/test_restructure.py`: the parser, each score, the number check, the report, and
  that every id in an expectations file is in its document and the other way round.
- `python3 scripts/ai-eval/test_score.py`: unchanged, still passes.
- Both with `python3` alone, no packages.
- No Maven gate: nothing under `modules/` changes. `scripts/check-doc-links.sh` for the documents.

## Out of scope

- Any change to the server, its prompts or its schemas (#711 to #715).
- Running the evaluation with a domain (#721).
- A local model. #365 did that for the reviews, and #715 can add it when there is a definition to run.

## Risks

| Risk | What is done about it |
|---|---|
| The expectations fit the output | They are written first, and the third document is held out. |
| A pattern matches the wrong entry | The report lists what matched, and every reply is read. |
| A CLI loads the user's own files | Checked with a probe before the runs. `claude` can be told not to, `codex` can't. Every reply is scanned and read. |
| The result holds for one model only | Two CLIs from two vendors, and the model is recorded for each run. |

## What was built and checked

Added 2027-01-02, after the work.

- The documents, the expectations, the prompt, `filler.json` for long documents, `restructure.py` with its
  tests, and a section in `scripts/ai-eval/README.md`. A few lines in `doc/guides/AI_ASSISTANT_SETUP.md`,
  section 12, say that the script exists and that Requel doesn't have the step.
- Two rounds of changes to the prompt, of the three allowed. Both after runs of `stories.md` and
  `clear.md` with `claude`.
- Calls: `claude` 31 (6 for the prompt, 9 for the baseline, 15 for long documents, one to try the command
  in the README), `codex` 9, and 21 imports in a Requel of its own, on its own port and database. Both were
  stopped afterwards. The last import, of a long rewrite, was made after the review.
- The order on 2027-01-02, from the times of the files and of the runs:

  | Time | What |
  |---|---|
  | 07:52:48 | the documents and the expectations as they were before the first run |
  | 07:56:29 | the first run |
  | 07:58:24 | round 2. `asLines` was added to `clear.expect.json` just before it. No type changed |
  | 07:59:43 | the final prompt, and round 3 |
  | 08:01:03 | the first of the final runs |
  | 08:02:31 | `shall.md` for the first time |

  After the review, some patterns in the expectations got word boundaries. No type and no result changed.
- The long documents took more runs than planned. The first filler had eight kinds of section, and the
  model folded them as the patterns they were. It was replaced with 48 kinds, and the lengths were run
  again. The result has both.
- The scoring was corrected where reading the replies showed that it was wrong. The first version of the
  result left three of these changes out, and this plan called its list complete. The review found that. The
  list was then compared with every edit of the script after the first run, and now has all of them, with the
  old figures. None touches the type that a statement is expected to have.
- **Reviewed by a sub-agent that didn't write it.** It read the nine committed replies by hand and scored
  them again, and the figures hold. Its findings were about the conditions in the summary, what the score
  can't see, and the unlisted changes of the scoring. They are settled in the result, the script and the
  README.

| Acceptance criterion | Result |
|---|---|
| Both documents and their expectations are in `scripts/ai-eval`, and the script scores a run against them | **Verified:** three documents. `restructure.py score` on the committed replies gives the figures in the result. The score shows where a statement went and not what the rewrite says, so the replies were read as well |
| A baseline is recorded for each document, with its run time | **Verified:** three runs of each document with each CLI, in the result |
| The well-written document comes back nearly unchanged: no story that reads as a story is reclassified, and no stakeholder is added | **Verified:** 34 of 34 in all six runs, no story reclassified, no stakeholder added, at least 99% of the words kept. `claude` added nothing. `codex` added two or three open issues each time |
| The write-up says whether to go on, what the prompt still gets wrong, and whether a long document fits in one call | **Verified** that it says all three. How long a document may be rests on one generated document, and the import of a long rewrite on one run |

| Check | Result |
|---|---|
| `test_restructure.py`, 55 tests, with Python 3.9 and with the default `python3`, no packages | **Verified:** pass, none skipped |
| `test_score.py` | **Verified:** passes, unchanged |
| `scripts/check-doc-links.sh` | **Verified:** no broken link |
| Maven, Angular and Playwright gates | Not run. Nothing under `modules/` or `requel-angular/` changed |
| No private text in a committed reply | **Verified:** scanned for an e-mail address and the account's name, and each of the nine replies was read. A test shows that a reply with such text is dropped |
| `extract` against a running Requel, after it was reorganised | **Verified:** the import of the long rewrite. `--rescore` of the 18 saved imports gives the same report as before |

## Decided without Ron

| Question | Choice | Why | If Ron chooses otherwise |
|---|---|---|---|
| Is one faulty document enough? | No. A third one, in "shall" style, and never used for tuning | With one, a prompt that learned "a user story may be a goal" would score full marks | Leave it out. `claude`'s result stays the same, and the warning from `codex` is gone |
| What counts as good enough? | The bar above, set before the first run | Without one, the result could be argued either way | The figures stay. Only the verdict has to be written again |
| `codex` read three "shall" statements as goals, and a person could agree. Change the expectations? | No. They stay, and its score of 82% stands | Changing them to fit a reply is what the ticket warns about | Allow "goal" for 2.5, 3.1 and 3.5. `codex` then meets the 90% |
| `codex` can't run without the user's global instruction file. Use it? | Yes, as it is, for nine runs and as a second opinion only. The coordinating agent agreed | One model alone would have hidden that the result depends on the model | Drop its figures. Nothing else depends on them |
| Which model of `claude`? | `claude-opus-5-6`, named in every command | The CLI's own default changed between two calls | Run the baseline again, about 3 minutes |
| Stop after two rounds of changes to the prompt? | Yes | Both documents it was tuned on were at full marks, so a third round had nothing to aim at | Add a harder document first |
| Commit which raw results? | The nine replies of `claude`, and the candidates of the 18 imports | The next prompt or import can be compared with them. The replies of `codex` stay out, as decision 10 says | Leave out the candidates (250 KB). The table in the result remains |
| What is the longest document to promise? | About 32,000 characters for the rewrite. For the import of the rewrite nothing is promised above about 8,000 | Three runs of three kept each statement on its own there, all of one generated document. At 59,000 scenarios were folded. A longer rewrite is imported in parts, and that was tried once | #715 sets another limit, or measures it again with real documents |
