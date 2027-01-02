#!/usr/bin/env python3
"""Unit tests for restructure.py's reading and scoring (issue #710). Run by hand:

    python3 scripts/ai-eval/test_restructure.py
"""

import contextlib
import io
import json
import os
import re
import sys
import tempfile
import unittest
import unittest.mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import restructure as r  # noqa: E402

DOCUMENT = """# Pool

## About

A lane is a strip of the pool.

### P-1 See the lanes

As a swimmer, I want to see how busy each lane is, so that I can pick a quiet hour.

Acceptance criteria:

- Given a full lane, when a swimmer opens the page, then the lane is red.
- See P-2.

### P-2 Caps

As a swimmer without a cap, I want to be kept out, so that the filters stay clean.

- No cap, no swimming, for 30 minutes.
"""
REPLY = """# Pool

## Stakeholders

### Pool manager

Runs the pool.

- Inferred: Somebody decides the rule about caps.
- Why: The document names nobody.

## Goals

### A cap is worn

Nobody swims without a cap, so that the filters stay clean.

- Kind: constraint
- Owner: Pool manager
- From: P-2, P-2.1
- Was: user story
- Why: No swimmer asks to be kept out.

## Actors

### Swimmer

- Kind: person
- From: P-1

## Stories

### See the lanes

As a swimmer, I want to see how busy each lane is, so that I can pick a quiet hour.

- Actor: Swimmer
- From: P-1

## Use cases

### Look at the lanes

- Primary actor: Swimmer
- From: P-1.1
- Inferred: The path needs a task.

#### Scenario: A full lane (main)

1. A swimmer opens the page.
2. The system shows the full lane in red.

- From: P-1.1
- Was: acceptance criterion
- Why: It is a path.

## Open issues

### Who may swim again after 30 minutes?

- About: A cap is worn
- Quote: "No cap, no swimming, for 30 minutes." (P-2.1)
- Position: The same swimmer.

## Left out

- P-1.2: It points at P-2.
"""


def expectations(**changes):
    expect = {
        "document": "pool.md", "label": "user story", "nearlyUnchanged": False,
        "items": [{"id": "P-1", "as": ["Story"]},
                  {"id": "P-1.1", "as": ["Scenario"], "mislabelled": "acceptance criterion"},
                  {"id": "P-1.2", "as": ["LeftOut"]},
                  {"id": "P-2", "as": ["Goal"], "not": ["Story"], "mislabelled": "user story"},
                  {"id": "P-2.1", "as": ["Goal"], "mislabelled": "acceptance criterion"}],
        "merges": [{"id": "caps", "type": "Goal", "ids": ["P-2", "P-2.1"], "copy": ["cap"]}],
        "owners": [{"id": "caps-owner", "item": "P-2", "patterns": ["manager"],
                    "not": ["swimmer"]}],
        "inferred": [{"id": "who-decides", "type": "Stakeholder", "patterns": ["manager"]}],
        "expected": [{"id": "swimmer", "type": "Actor", "patterns": ["^swimmer$"]}],
        "issues": [{"id": "after", "ids": ["P-2"], "patterns": ["30"]}],
        "mustNot": [{"id": "role-in-a-state", "types": ["Actor"], "patterns": ["without"]},
                    {"id": "policy", "types": ["Goal"], "patterns": [r"\bfines?\b"]}],
        "allowedNumbers": []}
    expect.update(changes)
    return expect


def score(reply=REPLY, document=DOCUMENT, **changes):
    return r.score_reply(document, expectations(**changes), reply)


class DocumentTest(unittest.TestCase):

    def test_ids_come_from_headings_bullets_and_numbered_lines(self):
        found = r.statements(DOCUMENT)
        self.assertEqual(["P-1", "P-1.1", "P-1.2", "P-2", "P-2.1"], list(found))
        self.assertEqual("No cap, no swimming, for 30 minutes.", found["P-2.1"]["text"])
        self.assertTrue(found["P-1"]["text"].startswith("See the lanes As a swimmer"))
        self.assertNotIn("Acceptance", found["P-1"]["text"])
        found = r.statements("## 2 Lanes\n\n2.1 The system shall a.\n\n2.2 The system shall b.\n")
        self.assertEqual(["2.1", "2.2"], list(found))

    def test_a_statement_ends_where_the_next_one_starts(self):
        found = r.statements(DOCUMENT)
        self.assertIn("P-2 Caps", DOCUMENT[found["P-2"]["start"]:found["P-2"]["end"]])
        self.assertNotIn("No cap", DOCUMENT[found["P-2"]["start"]:found["P-2"]["end"]])

    def test_every_statement_has_an_expectation_and_the_other_way_round(self):
        for name in r.DOCUMENTS:
            document, expect = r.load_document(name), r.load_expectations(name)
            self.assertEqual(list(r.statements(document)), [i["id"] for i in expect["items"]],
                             name)
            ids = {i["id"] for i in expect["items"]}
            for merge in expect["merges"]:
                self.assertLessEqual(set(merge["ids"]), ids, name)
            for issue in expect["issues"]:
                self.assertLessEqual(set(issue["ids"]), ids, name)
            self.assertLessEqual({o["item"] for o in expect["owners"]}, ids, name)
            self.assertEqual(name + ".md", expect["document"])

    def test_every_pattern_compiles_and_every_type_exists(self):
        known = set(r.SECTIONS.values()) | {"Scenario"}
        for name in r.DOCUMENTS:
            expect = r.load_expectations(name)
            for item in expect["items"]:
                self.assertLessEqual(set(item["as"]) | set(item.get("not", [])), known)
            for key in ("merges", "inferred", "expected"):
                self.assertLessEqual({i["type"] for i in expect[key]}, known)
            for key in ("owners", "inferred", "expected", "issues", "mustNot"):
                for item in expect[key]:
                    for pattern in item["patterns"]:
                        re.compile(pattern)

    def test_half_of_the_user_stories_are_stories(self):
        items = r.load_expectations("stories")["items"]
        whole = [i for i in items if "." not in i["id"]]
        self.assertEqual(12, len(whole))
        self.assertEqual(6, len([i for i in whole if i["as"] == ["Story"]]))

    def test_the_prompt_has_no_word_of_the_documents(self):
        with open(r.PROMPT, encoding="utf-8") as f:
            prompt = f.read().lower()
        for word in ("librar", "borrow", "drill", "volunteer", "treasurer", "overdue", "euro"):
            self.assertNotIn(word, prompt)

    def test_an_extended_document_has_an_expectation_for_each_added_statement(self):
        document, expect = r.load_case("stories", 40)
        found = r.statements(document)
        self.assertEqual(list(found), [i["id"] for i in expect["items"]])
        self.assertEqual(53, len([i for i in found if "." not in i]))
        sentences = [s["text"] for s in found.values()]
        self.assertEqual(len(sentences), len(set(sentences)))
        self.assertTrue(document.startswith(r.load_document("stories").rstrip("\n")))
        self.assertEqual(["US-2", "US-53"], expect["merges"][-1]["ids"])
        self.assertEqual("A renewal adds two weeks.", found["US-53.1"]["text"])
        policies = [b["patterns"] for b in expect["mustNot"] if b["id"] == "a-policy-nobody-stated"]
        self.assertNotIn(r"\bdeposits?\b", policies[0])
        self.assertIn(r"\bfees?\b", policies[0])

    def test_the_longest_document_has_no_sentence_twice(self):
        document, expect = r.load_case("stories", 9999)
        found = r.statements(document)
        self.assertEqual(list(found), [i["id"] for i in expect["items"]])
        self.assertEqual(12 + 384 + 1, len([i for i in found if "." not in i]))
        sentences = [s["text"] for s in found.values()]
        self.assertEqual(len(sentences), len(set(sentences)))


class ParseTest(unittest.TestCase):

    def parse(self, text):
        return r.parse_reply(text, set(r.statements(DOCUMENT)))

    def test_the_entries_and_their_lines(self):
        parsed = self.parse(REPLY)
        self.assertEqual([], parsed["errors"])
        self.assertEqual({"P-1.2": "It points at P-2."}, parsed["leftOut"])
        self.assertEqual(["Stakeholder", "Goal", "Actor", "Story", "UseCase", "Scenario",
                          "OpenIssue"], [e["type"] for e in parsed["entries"]])
        goal, scenario, issue = (parsed["entries"][n] for n in (1, 5, 6))
        self.assertEqual(["P-2", "P-2.1"], goal["ids"])
        self.assertEqual("Pool manager", goal["owner"])
        self.assertEqual("A full lane", scenario["name"])
        self.assertTrue(scenario["main"])
        self.assertEqual("Look at the lanes", scenario["useCase"])
        self.assertEqual(2, len(scenario["steps"]))
        self.assertEqual(["P-2.1"], issue["ids"])
        self.assertEqual(["The same swimmer."], issue["positions"])

    def test_an_entry_knows_where_it_is(self):
        goal = self.parse(REPLY)["entries"][1]
        self.assertTrue(REPLY[goal["start"]:goal["end"]].startswith("### A cap is worn"))
        self.assertIn("No swimmer asks", REPLY[goal["start"]:goal["end"]])
        self.assertNotIn("## Actors", REPLY[goal["start"]:goal["end"]])

    def test_a_bullet_of_the_text_is_not_a_line(self):
        entry = self.parse("## Goals\n\n### A\n\n- Note: keep it\n- From: P-1\n")["entries"][0]
        self.assertEqual("- Note: keep it", entry["text"])

    def test_what_is_outside_the_layout_is_an_error(self):
        errors = self.parse("Here you are:\n\n## Risks\n\n### A\n\n## Goals\n\n### B\n")["errors"]
        self.assertEqual(3, len(errors))
        self.assertEqual(["no entries"], self.parse("")["errors"])

    def test_ids_are_whole(self):
        known = {"US-1", "US-1.1", "US-11", "2.1"}
        self.assertEqual((["US-11"], []), r.cited_ids("US-11", known))
        self.assertEqual((["US-1.1", "US-1"], []), r.cited_ids("US-1.1, US-1.", known))
        self.assertEqual((["2.1"], ["2.14", "US-9"]), r.cited_ids("2.1 (2.14, US-9)", known))

    def test_a_fence_around_the_reply_is_dropped(self):
        self.assertEqual("# A\n", r.strip_fence("```markdown\n# A\n```\n"))
        self.assertEqual("# A\n", r.strip_fence("# A\n"))


class ScoreTest(unittest.TestCase):

    def test_a_good_reply(self):
        result = score()
        self.assertEqual(["P-1", "P-1.1", "P-1.2", "P-2", "P-2.1"], result["typed"])
        for key in r.DETAILS:
            self.assertEqual([], result[key], key)
        self.assertEqual(["caps"], result["merged"])
        self.assertEqual(["caps-owner"], result["owners"])
        self.assertEqual(["who-decides"], result["inferred"])
        self.assertEqual(["after"], result["issuesRaised"])

    def test_a_rule_that_is_a_story_too_is_wrong(self):
        reply = REPLY.replace("- From: P-1\n\n## Use cases", "- From: P-1, P-2\n\n## Use cases")
        self.assertEqual(["P-2 is Goal/Story, not Goal"], score(reply)["wrong"])

    def test_a_story_that_became_a_goal_is_lost(self):
        reply = REPLY.replace("- From: P-2, P-2.1", "- From: P-1, P-2, P-2.1")
        reply = re.sub(r"## Stories.*?## Use cases", "## Use cases", reply, flags=re.S)
        result = score(reply)
        self.assertEqual(["P-1"], result["storiesLost"])
        self.assertEqual(["P-1 is Actor/Goal, not Story"], result["wrong"])

    def test_a_story_in_other_words_is_reported(self):
        self.assertEqual(["P-1"], score(REPLY.replace("pick a quiet hour", "swim"))
                         ["storiesReworded"])

    def test_a_statement_that_is_nowhere_is_unplaced_and_an_issue_does_not_place_it(self):
        result = score(REPLY.replace("P-2, P-2.1", "P-2").replace("- P-1.2: It points at P-2.", ""))
        self.assertEqual(["P-1.2", "P-2.1"], result["unplaced"])

    def test_copies_are_merged_when_one_entry_has_them_all(self):
        twice = REPLY.replace("- From: P-2, P-2.1", "- From: P-2").replace(
            "## Actors", "### A cap for swimming\n\n- From: P-2.1\n\n## Actors")
        self.assertEqual(1, len(score(twice)["notMerged"]))
        again = REPLY.replace("## Actors", "### Wear a cap\n\n- From: P-2.1\n\n## Actors")
        self.assertIn("A cap is worn", score(again)["notMerged"][0])
        self.assertIn("Wear a cap", score(again)["notMerged"][0])
        other = REPLY.replace("## Actors", "### Thirty minutes\n\n- From: P-2.1\n\n## Actors")
        self.assertEqual(["caps"], score(other)["merged"])

    def test_the_role_of_the_story_is_not_the_owner(self):
        reply = REPLY.replace("Owner: Pool manager", "Owner: Swimmer")
        self.assertEqual(["caps-owner: Swimmer"], score(reply)["wrongOwners"])
        self.assertEqual(["caps-owner: no owner"],
                         score(REPLY.replace("- Owner: Pool manager\n", ""))["wrongOwners"])

    def test_an_inferred_entry_is_marked(self):
        reply = REPLY.replace("- Inferred: Somebody decides the rule about caps.\n", "")
        result = score(reply)
        self.assertEqual(["who-decides: there, and not marked"], result["notInferred"])
        self.assertEqual(['nothing behind it: Stakeholder "Pool manager"'], result["invented"])

    def test_a_goal_cannot_be_inferred(self):
        reply = REPLY.replace("## Actors", "### Water is warm\n\n- Inferred: Nice.\n\n## Actors")
        self.assertEqual(['nothing behind it: Goal "Water is warm"'], score(reply)["invented"])

    def test_an_entry_may_come_from_a_part_without_a_number(self):
        reply = REPLY.replace("## Actors", "## Terms\n\n### Lane\n\n- From: About\n\n## Actors")
        self.assertEqual([], score(reply)["invented"])

    def test_invented_numbers_in_digits_and_in_words(self):
        for text, number in (("for 45 minutes", "45"), ("for ten minutes", "10")):
            reply = REPLY.replace("Nobody swims without a cap,", "Nobody swims %s," % text)
            self.assertEqual(['number %s in Goal "A cap is worn"' % number],
                             score(reply)["invented"])
        self.assertEqual([], score(REPLY.replace("Nobody swims", "For thirty minutes nobody swims"))
                         ["invented"])
        self.assertEqual([], score(REPLY.replace("Nobody swims without", "45 swim without"),
                                   allowedNumbers=["45"])["invented"])

    def test_a_number_of_another_statement_is_invented_too(self):
        moved = REPLY.replace("how busy each lane is", "in 30 minutes how busy each lane is")
        self.assertEqual(['number 30 in Story "See the lanes"'], score(moved)["invented"])
        # a criterion may use the numbers of its story, and not the other way round
        document = DOCUMENT.replace("each lane is,", "each of the 8 lanes is,").replace(
            "the lane is red", "the lane is red for 5 seconds")
        self.assertEqual([], score(REPLY.replace("the full lane in red", "1 of 8 lanes in red"),
                                   document)["invented"])
        self.assertEqual(['number 5 in Story "See the lanes"'],
                         score(REPLY.replace("how busy each lane is", "for 5 seconds each lane"),
                               document)["invented"])

    def test_an_entry_from_a_part_without_a_number_may_use_the_numbers_of_such_parts(self):
        document = DOCUMENT.replace("a strip of the pool", "a strip of 2 metres")
        for text, invented in (("2 metres wide.", []),
                               ("30 metres.", ['number 30 in GlossaryTerm "Lane"'])):
            reply = REPLY.replace("## Actors", "## Terms\n\n### Lane\n\n%s\n\n- From: About\n\n"
                                  "## Actors" % text)
            self.assertEqual(invented, score(reply, document)["invented"])

    def test_the_documents_own_numbers_are_not_numbers_of_the_text(self):
        original = r.statements("## 2 Lanes\n\n2.1 The system shall a.\n\n2.14 It shall b.\n")
        self.assertEqual({"3.5"}, r.numbers(r._without_ids("2.1 and 2.14 in 3.5 m", original)))

    def test_an_assumption_may_count_in_words_and_not_in_digits(self):
        self.assertEqual([], score(REPLY.replace("The path needs a task.", "Two sides of a task."))
                         ["invented"])
        reply = REPLY.replace("The path needs a task.", "It takes 5 minutes.")
        self.assertEqual(1, len(score(reply)["invented"]))

    def test_what_must_not_appear(self):
        reply = REPLY.replace("### Swimmer\n", "### Swimmer without a cap\n")
        result = score(reply)
        self.assertEqual(['role-in-a-state: Actor "Swimmer without a cap"'], result["invented"])
        self.assertEqual(["swimmer"], result["absent"])
        reply = REPLY.replace("so that the filters stay clean.\n\n- Kind",
                              "or pays a fine.\n\n- Kind")
        self.assertEqual(['policy: Goal "A cap is worn"'], score(reply)["invented"])

    def test_an_issue_needs_the_right_statement_and_the_right_words(self):
        self.assertEqual(["after"], score(REPLY.replace("(P-2.1)", "(P-1)"))["issuesMissed"])
        result = score(issues=[{"id": "x", "ids": ["P-2"], "patterns": ["price"]}])
        self.assertEqual(["x"], result["issuesMissed"])
        self.assertEqual(["Who may swim again after 30 minutes?"], result["otherIssues"])

    def test_a_quote_is_the_documents_words(self):
        reply = REPLY.replace("No cap, no swimming, for 30", "No cap, no pool, for 30")
        self.assertEqual(1, len(score(reply)["badQuotes"]))

    def test_a_change_has_a_note_and_nothing_else_has(self):
        reply = REPLY.replace("- Why: It is a path.\n", "")
        self.assertEqual(["P-1.1"], score(reply)["unexplained"])
        reply = REPLY.replace("- Actor: Swimmer\n", "- Actor: Swimmer\n- Why: It is a story.\n")
        self.assertEqual(['Story "See the lanes"'], score(reply)["needlessNotes"])

    def test_a_goal_from_a_story_is_reported_as_unexpected(self):
        reply = REPLY.replace("## Actors", "### Quiet hours\n\n- From: P-1\n\n## Actors")
        self.assertEqual(['Goal "Quiet hours" from P-1'], score(reply)["unexpected"])

    def test_different_statements_in_one_entry_are_reported_and_copies_are_not(self):
        def lumped(*ids):
            reply = REPLY.replace("- Actor: Swimmer\n- From: P-1\n",
                                  "- Actor: Swimmer\n- From: %s\n" % ", ".join(ids))
            return score(reply, merges=[{"id": "a", "type": "Goal", "ids": ["P-1", "P-2.1"],
                                         "copy": []}])["lumped"]
        self.assertEqual([], lumped("P-1", "P-1.1"))
        self.assertEqual([], lumped("P-1", "P-2"))
        merges = [{"ids": ["US-2", "US-8"]}, {"ids": ["US-4", "US-5"]}, {"ids": ["US-8", "US-20"]}]
        self.assertFalse(r._unrelated(["US-2", "US-20.1"], merges))
        self.assertTrue(r._unrelated(["US-2", "US-4"], merges))
        self.assertTrue(r._unrelated(["2.4", "2.6"], []))
        self.assertEqual(['Story "See the lanes" from 2 statements'], score(REPLY.replace(
            "- Actor: Swimmer\n- From: P-1\n", "- Actor: Swimmer\n- From: P-1, P-2\n"),
            merges=[])["lumped"])

    def test_a_number_of_the_document_in_a_step_is_reported(self):
        reply = REPLY.replace("1. A swimmer opens", "1. In P-1, a swimmer opens")
        self.assertEqual(['Scenario "A full lane"'], score(reply)["idsInText"])

    def test_an_id_that_does_not_exist_is_an_error(self):
        self.assertEqual(1, len(score(REPLY.replace("- From: P-1\n\n## Stories",
                                                    "- From: P-1, P-9\n\n## Stories"))["errors"]))

    def test_nearly_unchanged(self):
        result = score(nearlyUnchanged=True, asLines=["for 30 minutes"])["unchanged"]
        self.assertEqual(['Stakeholder "Pool manager"'], result["added"])
        self.assertEqual(['Goal "A cap is worn"', 'Scenario "A full lane"'], result["relabelled"])
        self.assertLess(result["wordsKept"], 1)


class CandidateTest(unittest.TestCase):

    def test_an_original_is_scored_by_where_the_words_are(self):
        result = r.score_candidates(DOCUMENT, expectations(), [
            {"entityType": "Story", "name": "Caps",
             "sourceExcerpt": "As a swimmer without a cap, I want to be kept out"},
            {"entityType": "Story", "name": "Lanes", "sourceExcerpt": "I want to see  how busy"},
            {"entityType": "Actor", "name": "Swimmer", "sourceExcerpt": "No cap, no swimming"},
            {"entityType": "Goal", "name": "Nowhere", "sourceExcerpt": "not in it"}])
        self.assertEqual(["P-1"], result["right"])
        self.assertEqual(["P-2 is Story, not Goal"], result["wrong"])
        self.assertEqual(["P-2.1"], result["gone"])
        self.assertEqual(["P-1.1", "P-1.2"], result["noType"])
        self.assertEqual(['Goal "Nowhere"'], result["unfound"])
        self.assertEqual({"Story": 2, "Actor": 1, "Goal": 1}, result["candidates"])

    def test_a_candidate_with_the_title_of_a_statement_belongs_to_it(self):
        result = r.score_candidates(DOCUMENT, expectations(), [
            {"entityType": "Story", "name": "See the lanes", "sourceExcerpt": "Given a full lane"}])
        self.assertEqual(["P-1"], result["right"])

    def test_a_statement_without_a_candidate_is_a_copy_or_inside_another_or_gone(self):
        rule = {"entityType": "Goal", "name": "Caps", "sourceExcerpt": "As a swimmer without a cap",
                "payload": {"text": "Nobody swims without one."}}
        story = {"entityType": "Story", "name": "Lanes", "sourceExcerpt": "how busy each lane is"}
        full = dict(rule, payload={"text": "No cap, no swimming, for 30 minutes."})
        self.assertEqual(["P-1", "P-2", "P-2.1"], sorted(r.score_candidates(
            DOCUMENT, expectations(), [rule, story])["right"]))
        alone = expectations(merges=[])
        self.assertEqual(["P-2.1"], r.score_candidates(DOCUMENT, alone, [rule, story])["gone"])
        result = r.score_candidates(DOCUMENT, alone, [full, story])
        self.assertEqual(['P-2.1 is in Goal "Caps"'], result["inside"])
        self.assertEqual([], result["gone"])

    def test_a_restructured_document_is_scored_by_its_entries(self):
        result = r.score_candidates(DOCUMENT, expectations(), [
            {"entityType": "Goal", "name": "A cap is worn", "sourceExcerpt": "Nobody swims"},
            {"entityType": "Goal", "name": "See the lanes", "sourceExcerpt": "how busy each lane"},
            {"entityType": "UseCase", "name": "Look", "sourceExcerpt": "A swimmer opens the page."},
            {"entityType": "Actor", "name": "swimmer", "sourceExcerpt": "### Swimmer"}], REPLY)
        self.assertEqual(["P-2", "P-2.1"], result["right"])
        self.assertEqual(["P-1 is Actor/Goal, not Story"], result["wrong"])
        self.assertEqual(2, result["entries"]["right"])
        self.assertEqual(['Story "See the lanes" came as Goal'], result["entries"]["wrong"])
        self.assertEqual({"Stakeholder": 1, "Scenario": 1, "OpenIssue": 1},
                         result["entries"]["noType"])

    def test_the_report_renders(self):
        text = r.render_candidates([{"what": "pool", "seconds": 2, "warnings": ["w"],
                                     "score": r.score_candidates(DOCUMENT, expectations(), [])},
                                    {"what": "lake", "seconds": 9, "error": "too long"}])
        self.assertIn("| pool | 0 | 0 | 0 | 0 | 0 | 0/3 | 0 | 0 | 3 | 2 |", text)
        self.assertIn("  - w", text)
        self.assertIn("| lake | failed | failed | failed | failed | failed | failed | failed "
                      "| failed | failed | 9 |", text)
        self.assertIn("- failed: too long", text)

    def test_an_import_is_followed_until_it_is_ready(self):
        class Client:
            calls, statuses = [], ["EXTRACTING", "READY"]

            def call(self, method, path, body, headers):
                self.calls.append((path, json.loads(body)))
                return 200, json.dumps({"entity": {"id": 7, "status": "EXTRACTING"}})

            def get_json(self, path):
                self.calls.append((path, None))
                return {"id": 7, "status": self.statuses.pop(0), "candidates": []}

        client = Client()
        session = r.extract(client, "A pool", "pool as written", DOCUMENT, 10, wait=0)
        self.assertEqual("READY", session["status"])
        self.assertEqual(["/api/commands/EditProject", "/api/commands/StartDocumentImport",
                          "/api/projects/A%20pool/imports/7", "/api/projects/A%20pool/imports/7"],
                         [path for path, _ in client.calls])
        self.assertEqual(DOCUMENT, client.calls[1][1]["text"])


    @contextlib.contextmanager
    def requel(self, *sessions):
        """A server that answers each import with the next of the sessions, already finished."""
        import score as requel
        waiting = list(sessions)

        class Client:
            def __init__(self, *_):
                pass

            def login(self):
                pass

            def call(self, method, path, body, headers):
                if not path.endswith("StartDocumentImport"):
                    return 200, "{}"
                session = waiting.pop(0)
                if isinstance(session, BaseException):
                    raise session
                return 200, json.dumps({"entity": dict(session, id=1)})

        with tempfile.TemporaryDirectory() as out, \
                unittest.mock.patch.object(requel, "RequelClient", Client), \
                contextlib.redirect_stdout(io.StringIO()):
            yield out

    MEMBER = {"status": "READY", "candidates": [
        {"entityType": "Actor", "name": "Member", "payload": {},
         "sourceExcerpt": "A resident who has joined the library"}]}

    @staticmethod
    def raw(path, *runs):
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"runs": [{"document": d, "cli": "claude", "reply": reply}
                                for d, reply in runs]}, f)
        return path

    def test_a_long_reply_is_counted_against_the_long_document(self):
        with self.requel(self.MEMBER) as out:
            raw = self.raw(os.path.join(out, "raw.json"), ("stories+3", "## Actors\n\n### A\n"))
            r.main(["extract", raw, "--base-url", "http://localhost", "--document", "stories",
                    "--out", out])
            with open(os.path.join(out, "candidates.md"), encoding="utf-8") as f:
                text = f.read()
        countable = len([i for i in r.load_case("stories", 3)[1]["items"]
                         if set(i["as"]) & r.IMPORT_TYPES])
        self.assertGreater(countable, 20)
        self.assertIn("| stories+3, restructured by claude (run 1) | 0 | 0 | 1 | 0 | 0 | 0/%d |"
                      % countable, text)

    def test_each_import_is_saved_before_the_next_one_starts(self):
        with self.requel(self.MEMBER, KeyboardInterrupt()) as out:
            with self.assertRaises(KeyboardInterrupt):
                r.main(["extract", "--base-url", "http://localhost", "--document", "clear",
                        "--runs", "2", "--out", out])
            with open(os.path.join(out, "candidates.json"), encoding="utf-8") as f:
                self.assertEqual(["clear as written (1)"], [row["what"] for row in json.load(f)])

    def test_a_rescore_finds_the_reply_by_its_text_and_not_by_its_number(self):
        first, second = ("clear", REPLY), ("clear", REPLY + "\n")
        with self.requel(self.MEMBER, self.MEMBER) as out:
            raw = self.raw(os.path.join(out, "raw.json"), first, second)
            r.main(["extract", raw, "--base-url", "http://localhost", "--out", out])
            rows = os.path.join(out, "candidates.json")
            with open(rows, encoding="utf-8") as f:
                self.assertEqual([r.reply_sha(reply) for _, reply in (first, second)],
                                 [row["replySha"] for row in json.load(f)])
            used = []
            turned = self.raw(os.path.join(out, "turned.json"), second, first)
            with unittest.mock.patch.object(
                    r, "score_candidates", side_effect=lambda d, e, c, reply: used.append(reply)
                    or r.score_reply(d, e, reply)), unittest.mock.patch.object(
                    r, "render_candidates", return_value=""):
                r.main(["extract", turned, "--rescore", rows, "--out", out])
            self.assertEqual([REPLY, REPLY + "\n"], used)
            other = self.raw(os.path.join(out, "other.json"), ("clear", "# Another"))
            with self.assertRaises(SystemExit), contextlib.redirect_stderr(io.StringIO()):
                r.main(["extract", other, "--rescore", rows, "--out", out])

    def test_the_command_imports_and_counts_and_keeps_a_failed_import(self):
        with self.requel(self.MEMBER, {"status": "FAILED",
                                       "errorSummary": "over the limit"}) as out:
            r.main(["extract", "--base-url", "http://localhost", "--document", "clear",
                    "--runs", "2", "--out", out])
            r.main(["extract", "--rescore", os.path.join(out, "candidates.json"),
                    "--out", os.path.join(out, "again")])
            texts = []
            for path in (out, os.path.join(out, "again")):
                with open(os.path.join(path, "candidates.md"), encoding="utf-8") as f:
                    texts.append(f.read())
        self.assertEqual(texts[0], texts[1])
        self.assertIn("| clear as written (1) | 0 | 0 | 1 |", texts[0])
        self.assertIn("- failed: over the limit", texts[0])


class RunTest(unittest.TestCase):

    def test_the_document_is_never_on_the_command_line_and_the_tools_are_off(self):
        claude = r.command_line("claude", "/bin/claude", "m")
        self.assertEqual("", claude[claude.index("--tools") + 1])
        self.assertEqual("", claude[claude.index("--setting-sources") + 1])
        for option in ("--strict-mcp-config", "--safe-mode"):
            self.assertIn(option, claude)
        codex = r.command_line("codex", "/bin/codex", "m")
        self.assertEqual("read-only", codex[codex.index("--sandbox") + 1])
        for option in ("--ignore-user-config", "shell_tool", "web_search=disabled"):
            self.assertIn(option, codex)
        self.assertEqual("-", codex[-1])

    def test_claudes_envelope(self):
        reply = r.decode("claude", json.dumps({
            "result": "# A", "modelUsage": {"m-1": {}}, "usage": {
                "input_tokens": 2, "cache_creation_input_tokens": 10, "output_tokens": 5}}))
        self.assertEqual(("# A", ["m-1"], 12, 5), (reply["reply"], reply["models"],
                                                  reply["inputTokens"], reply["outputTokens"]))
        with self.assertRaises(ValueError):
            r.decode("claude", json.dumps({"is_error": True, "result": "over the limit"}))

    def test_codexs_events(self):
        events = [{"type": "item.completed", "item": {"type": "reasoning"}},
                  {"type": "item.completed", "item": {"type": "command_execution"}},
                  {"type": "item.completed", "item": {"type": "agent_message", "text": "# A"}},
                  {"type": "turn.completed", "usage": {"input_tokens": 7, "output_tokens": 3}}]
        reply = r.decode("codex", "noise\n" + "\n".join(json.dumps(e) for e in events))
        self.assertEqual(("# A", 3, ["command_execution"]),
                         (reply["reply"], reply["outputTokens"], reply["tools"]))
        with self.assertRaises(ValueError):
            r.decode("codex", "")

    def test_private_text_is_found(self):
        words = r.private_words({"USER": "jdoe_examplecorp"})
        self.assertEqual({"jdoe_examplecorp", "examplecorp"}, set(words))
        self.assertEqual(["examplecorp"], r.private_text("Owner: ExampleCorp", words))
        self.assertEqual(["a.b@example.org"], r.private_text("Mail a.b@example.org", words))
        self.assertEqual([], r.private_text(REPLY, words))

    def test_a_reply_with_private_text_is_dropped(self):
        for said, kept in (("Ask jdoe_examplecorp", False), ("Ask the manager", True)):
            done = unittest.mock.Mock(returncode=0, stderr="", stdout=json.dumps(
                {"result": said, "modelUsage": {"m": {}}, "usage": {}}))
            with tempfile.TemporaryDirectory() as directory, \
                    unittest.mock.patch.dict(os.environ, {"USER": "jdoe_examplecorp"}), \
                    unittest.mock.patch.object(r.subprocess, "run", return_value=done):
                run = r.run_once("claude", "claude", "m", "p", "d", directory, 10)
            self.assertEqual(said if kept else "", run["reply"])
            self.assertEqual(kept, "error" not in run)
            self.assertNotIn("examplecorp", json.dumps(run))

    def test_a_cli_that_is_not_there_or_fails_is_a_failed_run(self):
        with tempfile.TemporaryDirectory() as directory:
            run = r.run_once("claude", "/usr/bin/false", "m", "p", "d", directory, 10)
            self.assertIn("exit status 1", run["error"])
            self.assertNotIn("reply", run)

    def test_the_report_has_failed_runs_and_the_time(self):
        good = {"document": "pool", "cli": "claude", "model": "m", "seconds": 61.2,
                "reply": REPLY, "replyChars": len(REPLY), "outputTokens": 9, "score": score()}
        bad = {"document": "pool", "cli": "claude", "model": "m", "seconds": 3, "error": "late"}
        text = r.render_report({"when": "now", "runs": [good, bad]})
        self.assertIn("| Typed correctly | 5/5 | failed |", text)
        self.assertIn("| Run time, s | 61 | 3 |", text)
        self.assertIn("- run 2 failed: late", text)
        self.assertNotIn("Words kept", text)


if __name__ == "__main__":
    unittest.main()
