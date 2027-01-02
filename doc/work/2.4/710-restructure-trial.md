# #710 Can a model restructure a requirements document before its import? The trial

- **Date:** 2027-01-02
- **Issue:** https://github.com/rreganjr/Requel/issues/710, phase 1 of
  [#709](709-restructure-import-epic.md). The plan, with the bar for going on, is
  [710-restructure-trial-plan.md](710-restructure-trial-plan.md).
- **Code:** `710-restructure-trial`, from `release/2.4` at `630bfc97`
- **Models:** `claude-opus-5-6` with the `claude` CLI 2.1.358, and `gpt-6.1-sol` with the `codex` CLI
  0.166.0
- **Prompt:** `scripts/ai-eval/restructure/prompt.md`, sha256 `859136ad6b44...`
- **Raw results:** [710-restructure-trial-raw.json](710-restructure-trial-raw.json) (the nine replies of
  `claude`) and [710-restructure-trial-candidates.json](710-restructure-trial-candidates.json) (what the
  import made of them). `scripts/ai-eval/README.md` has the commands that score both again. The replies of
  `codex`, and the long replies behind the 32,000 characters below, aren't committed.

## Summary

**Go on with `claude-opus-5-6`. With `gpt-6.1-sol`, only for documents like those the prompt was tuned on.
About 32,000 characters is from one generated document and covers the rewrite only.** The author reviews
the result in every case.

- `claude` met every line of the bar on all three documents, in every run, and that includes `shall.md`,
  the document the prompt was never tuned on.
- `codex` met it on the two documents the prompt was tuned on, and **missed three lines of it on
  `shall.md`**: 14 of 17 statements typed as expected where the bar is 90%, a story that became a goal, and
  the repeated rule left double in one run of three. The plan says what that means: below the bar on
  `shall.md` alone is "only for documents like the ones it was tuned on".
- **The result belongs to the model.** Only these two were tried. The default model of a Requel provider
  profile (`claude-sonnet-5-5`, `gpt-4o-mini`, `gemini-3.6-flash`, `llama3.1`) wasn't.
- **The score shows where a statement went, not what the rewrite says about it.** Only reading shows that.
  The nine replies of `claude` were read by hand by the reviewer, a sub-agent that didn't write the trial:
  every type is right.
- Today's import gains from it. Statements with a candidate of the right type go from 14 to 19 of 20 for
  the user stories, and from 10 or 11 to 14 of 14 for the "shall" document. That last figure hides a loss:
  "power tool" is gone from a merged rule, and the import of the original keeps it. The well-written
  document gains nothing and loses nothing.
- **The weakest point is a long document.** The reply isn't cut off. The model starts to fold statements
  together, and still cites every one of them, so a count of cited statements doesn't show it.
- **A rewrite is two to three times as long as a faulty original,** and the import splits a text above
  24,000 characters. So the three runs of each import hold for originals up to about 8,000 characters. One
  longer one, 18,772 characters, was imported once, in two parts. Every entry with a candidate type came
  through.

What this can't show: the documents are short and invented, and the same author wrote the documents, the
expectations and the prompt. A score of 100% on them says that the prompt handles these faults. It doesn't
say how common other faults are in real documents. Before #715 is built, run the prompt on one or two real
documents and read the result. The command is in the README, and nothing of it needs to be committed.

## The bar

Set in the plan before the first run. Three runs of each document, with the final prompt.

| Measure | Bar | `claude` | `codex` |
|---|---|---|---|
| Typed correctly, `stories.md` | 90% | 37 of 37, three times | 37 of 37, three times |
| Typed correctly, `shall.md` (held out) | 90% | 17 of 17, three times | **14 of 17, three times (82%)** |
| Stories stayed stories | all | 6 of 6 and 3 of 3 | 6 of 6, and **2 of 3** |
| The repeated rule is one goal | every run | every run | `stories.md` every run, `shall.md` **two of three** |
| Planted open issues raised | 90% | all | all |
| Invented numbers and policies | none | none | none |
| Neither placed nor listed as left out | 5% | none | none |
| `clear.md`: reclassified stories, added stakeholders | none | none | none |
| `clear.md`: same type | 95% | 34 of 34 | 34 of 34 |

The three statements that `codex` typed differently are the same in each run: 2.5, 3.1 and 3.5 of
`shall.md` came back as goals. 2.5 and 3.5 say what happens when a condition is met ("When the treasurer
refuses a purchase request, the system shall tell the member..."), and the prompt says both that such a
sentence is a rule and that several actions in a row are a scenario. 3.1 lets a member ask for a tool "so
that the library learns what people need", which is the library's purpose and not the member's. A person
could defend either reading. The expectations were written first, so they stay, and the score stands.

The `codex` CLI always loads the user's global instruction file and has no switch for it. Its figures are
for a prompt with other text in front, and can't be compared one to one with those of `claude`.

### What the score can't see

The score follows the numbers that an entry cites. It doesn't compare what the entry says with what the
statement says. The reviewer planted 35 errors in copies of the replies. With the script as it was then, 25
of them moved no row of the report, and none moved "Typed correctly". Some of the same kind, planted in the
first reply for `stories.md` and scored with the script as it is now:

| Planted error | "Typed correctly" | Another row that moves |
|---|---|---|
| Every text and every step replaced by filler words | 37 of 37 | stories reworded |
| A rule turned into its opposite | 37 of 37 | none |
| A step added to a path | 37 of 37 | none |
| A guessed owner for a rule | 37 of 37 | none |
| A deadline for the gap in US-3.3, in words: "by the next morning" | 37 of 37 | none |
| The same with a number from another statement: "within 14 days" | 37 of 37 | invented numbers. This one is new: until the review, a number that stood anywhere in the document passed |

So a good score is needed and isn't enough. The bar counts only together with the reading of the replies.

## The baseline

Medians of three runs, and the range where they differ. Three `claude` calls ran at a time, and `codex` ran
beside them. The load average of the machine was about 8.

| Document | CLI | Run time | Reply, characters | Reply, tokens | Other issues raised |
|---|---|---|---|---|---|
| `stories.md` (5,049 characters) | `claude` | 71 s (68 to 74) | 14,917 | 9,443 | 0 to 3 |
| | `codex` | 75 s (70 to 76) | 14,573 | 4,738 | 1 to 3 |
| `clear.md` (5,559) | `claude` | 20 s | 6,034 | 2,875 | none |
| | `codex` | 35 s (34 to 41) | 6,643 | 2,034 | 2 to 3 |
| `shall.md` (2,220) | `claude` | 39 s (37 to 42) | 7,287 | 4,983 | 1 to 2 |
| | `codex` | 47 s (44 to 50) | 6,309 | 2,546 | 0 to 3 |

`clear.md` came back from `claude` with the same words in all three runs, 99% of the original's. What
changed is the layout: "Owner: Library Committee" became a line of its entry. `codex` kept 99% to 100%.

## How the prompt got there

Two rounds of changes, each after one run of the first two documents with `claude`. `shall.md` was run for
the first time with the final prompt.

| Round | `stories.md` | `clear.md` | What changed after it |
|---|---|---|---|
| 1 | 36 of 37, 1 of 2 copies merged, 26 of 26 notes | 33 of 34: a short tale became a scenario | A sentence that says what always happens is a rule. A short tale that is given as a story stays one. A path told from two sides is one scenario |
| 2 | 37 of 37, 2 of 2, but 15 of 27 notes | 34 of 34 | A criterion that is a goal or a scenario always gets its "Was" and "Why" |
| 3 | 37 of 37, 2 of 2, 27 of 27 | 34 of 34 | Final |

The first two documents can't tell a better prompt from this one any more. Changes from here need harder
documents. They also prove less than a full score suggests: three of the prompt's examples have the pattern
of a statement in `stories.md` (the plan, decision 4). `shall.md` is the better evidence.

No expectation of a type was changed after the first run. These parts of the scoring were:

| Change | Why | Effect on a figure |
|---|---|---|
| Number words in an "Inferred" line aren't read as numbers | "two sides of the same task" counted as an invented 2 | 1 invented number in round 1 became 0 |
| A note counts as needless only when the statement has one allowed type | it may be right when there are two | needless notes in round 1, 2 and 1, became 0 |
| `asLines` in `clear.expect.json`, and "words kept" reads an entry's text and quotes, not its lines | a sentence that becomes a line of the layout isn't a lost sentence | words kept in round 1, 91%, became 100%. The final 99% and 100% are counted this way |
| New rows: stories reworded, ids in the text, statements lumped together | the first score didn't see them. The last one was added after the long documents below | none of the other rows |
| A policy that an added section states isn't invented | the sections about deposits counted as an invented policy | long documents only: 2, 4, 8 and 2 became 0. Not published |
| A statement without a candidate is a copy of one that has it, or inside another candidate, or gone | the first count called all three "no candidate" | `stories.md` as written +2, +1, +1, `shall.md` as written +1 each |
| A candidate also belongs to a statement whose title it has | its excerpt may be copied from a criterion below the title | `stories.md` as written +1, +3, 0 |

The last two moved the originals from 11, 10, 13 to 14, 14, 14 of 20, and from 9, 10, 9 to 10, 11, 10 of 14.
The rewrites didn't move. So both make the gain of a rewrite smaller, not larger.

These were changed after all the runs, because of the review. Everything was scored again, and no figure in
this document changed:

| Change | Why | What it finds |
|---|---|---|
| The numbers of an entry are compared with the statements it cites (for a criterion, also with its story), not with the whole document | a wrong number passed when it stood anywhere else | nothing in the 18 final replies. One false alarm at 113,825 characters, where an issue counts "the same two sentences" |
| The patterns in the expectations match whole words where a part could match by accident | "register" is also in "registered" | nothing |
| `extract` counts a long reply against the long document, saves after each import, and finds a reply by its hash | it took the document without the added sections | nothing: no long reply had been imported |

## A long document

`--extend` adds invented sections to `stories.md`. The last one repeats a rule of the first page and
contradicts another. `claude`, with medians where there are three runs.

| Document, characters | Statements | Runs | Reply, characters | Reply, tokens | Run time | Each statement on its own |
|---|---|---|---|---|---|---|
| 5,049 (`stories.md`) | 37 | 3 | 14,917 | 9,443 | 71 s | yes |
| 18,772 | 137 | 1 | 47,202 | 25,136 | 176 s | yes |
| 32,324 | 235 | 3 | 71,438 | 34,452 | 231 s | yes, in all three |
| 59,490 | 431 | 1 | 92,107 | 41,546 | 274 s | stories and goals yes, scenarios no |
| 113,825 | 823 | 1 | 66,299 | 35,182 | 232 s | no |

Up to four calls ran at a time, at a load average of about 16.

- **Nothing was cut.** The model ended each reply by itself. The longest had 41,546 tokens.
- **The repeat and the contradiction were found at every length,** also when the first and the last page of a
  document of 113,825 characters had to be compared. That is the case for one call and against splitting.
- **What goes wrong is folding.** At 59,490 characters, 39 scenarios stand for four alike ones each. At
  113,825, the stories and goals are folded as well, and the reply is shorter than the document. 192 stories
  came back as 24 templates, "I want to book a [tool] for a day that I choose", each with a list of its
  eight tools. A reader loses nothing, but an import would get 24 stories with a blank in them. Every
  statement was still cited, so "823 of 823 placed" was true and didn't show it.
- **The table can't separate length from repetition.** In the generated text they grow together. It has 48
  kinds of section, so each kind is there once at 18,772 characters, twice at 32,324, four times at 59,490
  and eight times at 113,825. With an earlier filler that had eight kinds, scenarios were folded at 36,000
  characters in one of two runs, and stories and goals at 68,000 in one of two. The line isn't sharp, and a
  real document may cross it earlier or later.
- The replies behind this table aren't committed. `run --extend` makes the same documents again, and the
  replies will differ.

Requel's own limits come first. They are defaults, and can be set:

| Limit | Default | Reached by |
|---|---|---|
| `REQUEL_AI_MAX_OUTPUT_TOKENS` (the API providers) | 4,000 tokens | `shall.md` already: 2,220 characters gave about 5,000 tokens |
| `requel.ai.cli.timeout` | 180 s | a document of about 19,000 characters, which took 176 s |
| `requel.import.max-chunk-chars`, for the original | 24,000 | a document this long is split today, and a rule in two parts is then seen by two calls |
| The same, for the rewrite | 24,000 | an original of about 8,000 characters. A rewrite of `stories.md` or `shall.md` is 2.9 to 3.5 times as long, and the long ones up to 32,000 are 2.2 to 2.5 times |

## What today's import makes of it

Each original was imported three times, and each of the nine replies of `claude` once. The extraction was
`release/2.4` at `630bfc97`, definition `ai-extract-requirements` version 1, with the `cli` provider and
`claude-opus-5-6`. #711 is changing it, and isn't in these figures. The load average was between 4 and 28,
because the long documents ran at the same time.

Only statements whose type the import has are counted: 20 of 37, 25 of 34 and 14 of 17.

| Document | Imported | Right type | Wrong type | Inside another candidate | Gone |
|---|---|---|---|---|---|
| `stories.md` | as written | 14, 14, 14 of 20 | 0, 2, 0 | 5, 3, 5 | 1, 1, 1 |
| | restructured | 19, 19, 19 | 1, 1, 1 | 0 | 0 |
| `clear.md` | as written | 25, 25, 25 of 25 | 0 | 0 | 0 |
| | restructured | 25, 25, 25 | 0 | 0 | 0 |
| `shall.md` | as written | 10, 11, 10 of 14 | 2, 3, 2 | 2, 0, 2 | 0 |
| | restructured | 14, 14, 14 | 0 | 0 | 0 |

- **Every entry of a rewrite that has a candidate type came back with that type,** in all nine imports.
- **Today's extraction does more of this than the epic says.** US-4, US-6, US-10 and US-12, rules in the
  form of a user story, came in as goals each time. In every import of the two faulty originals it also
  warned about the contradictions, the vague words and the repeated rule, without a restructure step. What
  it lacks is a place for the result. A rule ends up inside the text of a story. The three-week loan isn't
  a candidate in any import, only a warning. The repeated rule about overdue tools is a goal in one import
  of three, and in all three it is a story, "Loan refused for an overdue tool" or the like.
- **The count flatters the original.** Counted by hand, `stories.md` as written has 12, 15 and 12 of 20, not
  14 three times. In the first and the third import US-2, US-8 and US-11.3 count through a goal that isn't
  the rule: "Tools come back for the next person" is only the second half of the sentence, and "No
  arguments at the desk" only the reason. On the other side, each import has US-12 and US-12.1 in one goal,
  and the script credits only one of them.
- **Scenarios without a type come in as stories.** A use case candidate holds one scenario. Of the 12 or 13
  stories from a restructured `stories.md`, six are stories. The others are further scenarios of its use
  cases, and they are the one wrong type in the table (US-6). Until scenarios have a candidate type (#709's
  earlier phases), a rewrite makes this fault more visible, not less.
- The notes don't reach the candidates. Some come back as warnings. No candidate says "Was: user story".

### One long rewrite

The rewrites above have at most 15,639 characters, so each was imported in one part. The rewrite of the
document of 18,772 characters has 47,202, and was imported once, after the review, with the same commit,
provider and model, at a load average of 7 to 9.

| | |
|---|---|
| Parts | 2 |
| Time | 164 s |
| Candidates | 148: 49 goals, 56 stories, 33 use cases, 8 actors, 2 terms |
| Entries whose type the import has, and that came back with it | 122 of 122 |
| Statements with a candidate of the right type | 80 of 81. The one is US-6 again |
| Two candidates of one type with the same name | none |
| Warnings | 23 |

- **Nothing was lost at the cut.** It fell between two use cases. What didn't come through is what has no
  candidate type: 3 stakeholders and 6 open issues.
- **The second part can't see the first.** It had the use cases and not the goals they name, and a warning
  says to check that these "come from part 1". Both parts reported the two contradictions.
- 26 of the 56 stories are scenarios without a type, as above. In a long document that is nearly half.
- It is one run of one generated document. The reply and its candidates aren't committed.

## What the prompt still gets wrong

With `claude`, in the nine replies. All of them were read.

1. **A merged rule can lose a part of what it covers.** 2.4 of `shall.md` is about an "electrical tool" and
   2.6 about a "power tool". In all three rewrites the merged goal has only "electrical tool". "Power tool"
   is left in an open issue that asks which one is meant, and today's import has no candidate for an issue.
   It came back as a warning in all three. All three imports of the original keep both sentences in one goal.
   The score is 14 of 14 all the same.
2. **It can miss a contradiction that today's import finds.** 2.3 puts a tool back in the catalogue as soon
   as it is repaired, and 2.4 and 2.6 want a safety test first. The import of the original warned about that
   in three of three. Of the three rewrites, only the second asks it.
3. **Two of its rules pull against each other.** A goal is also "a sentence that says what always happens when
   a condition is met", and a scenario is also "a sentence in which several things are done one after
   another". Two of the three statements that `codex` typed differently, 2.5 and 3.5, fit both. That this is
   the cause is **Assumed**: nobody ran a prompt without the one or the other. #721 builds from this prompt. It wasn't
   changed after the final runs, so the figures belong to it as it is.
4. **Names change from run to run.** The same rule is "No borrowing with an overdue tool" in one reply and
   "Nobody borrows while they have an overdue tool" in another. An import that matches existing items by
   name will see new ones.
5. **So do small decisions:** whether a goal is marked as a constraint (US-3.3, 2.1), who owns the rules
   about the treasurer's approval (3.2 and 3.4: the library, the library, the treasurer), and under which
   use case the return of a reserved tool belongs (US-3.2).
6. **A merged scenario can name its sources in its steps:** "a ladder in US-2, a sander in US-8", in two
   of three replies for `stories.md`.
7. **The reasons are repetitive.** The "Why" lines are 15% to 22% of a rewritten `stories.md`, and many
   say that a path is a path.
8. **A use case can lack a main scenario.** "See my loans" has only the path with an empty list, because
   the document gives no other.
9. **Extra open issues vary,** from none to three. Those that came up were fair questions.

## What #715 should take from this

- Raise the output limit and the timeout for this call, or refuse the document before the call.
- Use one call for the rewrite, and say that it is meant for up to about 32,000 characters. Above that,
  warn. The figure is from one generated document, so measure it again with real ones.
- **Plan for the import of the rewrite, not only for the rewrite.** From an original of about 8,000
  characters, the rewrite is above 24,000 and goes in as parts. One of 47,202 did so, and every entry with a candidate type came through. The
  extraction could raise its limit for a rewrite, or get the names of the goals with each later part.
- Show the author the copies of a merged rule where their words differ. A merge is where a part of a rule
  got lost.
- Count more than cited statements. Also report an entry that cites statements of several sections which
  aren't copies. `restructure.py` has that check ("lumped").
- Show the author's label beside the new type, and let the author change it. A second model read three
  statements of 17 differently, and wasn't clearly wrong.
- Record the model. The result doesn't carry over from one to another.
- Build it after scenarios, stakeholders and open issues have candidate types, or most of what the rewrite
  adds has nowhere to go.

## Not tried

- A real document, and one that isn't in English.
- A local model, the API providers, and the default model of any provider profile. Both CLIs ran with a
  sign-in.
- The rewrite by `codex` through the import, and a long document with `codex`.
- The import of a long rewrite more than once, and of any above 47,202 characters. Above an original of about
  8,000 characters, "through today's import" rests on that one run.
- The prompt without one of the two rules that pull against each other.
- A domain. That is #721 and #722, with these documents.
