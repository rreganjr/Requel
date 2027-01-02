#!/usr/bin/env python3
#
# This file is part of Requel - the Collaborative Requirements Elicitation System.
# Copyright 2026 Ron Regan Jr. GPL v3 or later; see LICENSE.
#
"""Run and score the restructure prompt on the evaluation documents (issue #710).

  run      send a document with restructure/prompt.md to a CLI, claude or codex, and score the reply
  score    score saved replies again, without a run
  extract  put a document or a saved reply through a running Requel's import, count the candidates

A dev tool: it is not part of the build, and CI never runs it. Standard library only. See README.md
beside this file.
"""

import argparse
import concurrent.futures
import datetime as _dt
import difflib
import hashlib
import itertools
import json
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(HERE, "restructure")
PROMPT = os.path.join(DOCS, "prompt.md")
DOCUMENTS = ["stories", "clear", "shall"]
MAX_SECTIONS = 384  # eight times each kind of section in filler.json

SECTIONS = {"stakeholders": "Stakeholder", "goals": "Goal", "terms": "GlossaryTerm",
            "actors": "Actor", "stories": "Story", "use cases": "UseCase",
            "open issues": "OpenIssue", "left out": "LeftOut"}
LINES = ["from", "was", "why", "inferred", "kind", "owner", "supports", "actor", "goals",
         "primary actor", "other actors", "about", "quote", "position"]
# What a document can state by itself; the rest belongs to a statement, so an entry of one of these
# types for a statement that isn't one is worth reporting.
STATEMENT_TYPES = {"Goal", "Story", "Scenario"}
MAY_BE_INFERRED = {"Stakeholder", "Actor", "UseCase"}
# The types today's import can create (#503).
IMPORT_TYPES = {"Goal", "Story", "Actor", "UseCase", "GlossaryTerm"}
NUMBER_WORDS = {w: str(n) for n, w in enumerate(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen "
    "sixteen seventeen eighteen nineteen twenty".split())}
NUMBER_WORDS.update({"thirty": "30", "forty": "40", "fifty": "50", "sixty": "60", "ninety": "90",
                     "hundred": "100", "thousand": "1000"})
ID = r"[A-Z]{1,3}-\d+(?:\.\d+)?|\d+\.\d+"


# ---- the documents and the expectations (pure; covered by test_restructure.py) ----------------

def statements(markdown):
    """{id: {"text", "start", "end"}} for every statement that has an id, in the document's order.

    An id is a heading's own ("### US-1 Find a tool"), a numbered line's ("2.1 The system shall"),
    or, for a bullet under a heading with an id, that id and the bullet's place ("US-1.2").
    """
    found, current, bullets, offset = {}, None, 0, 0
    for line in markdown.splitlines(keepends=True):
        heading = re.match(r"#+\s+(.*)", line)
        own = re.match(r"(?:#+\s+)?(%s)\s+(.*)" % ID, line)
        bullet = re.match(r"[-*]\s+(.*)", line)
        if own:
            current, bullets = own.group(1), 0
            found[current] = {"text": own.group(2).strip(), "start": offset}
            last = current
        elif heading:
            current = last = None
        elif bullet and current:
            bullets += 1
            last = "%s.%d" % (current, bullets)
            found[last] = {"text": bullet.group(1).strip(), "start": offset}
        elif current and line.strip() and not re.match(r"acceptance criteria:?\s*$", line, re.I):
            found[last]["text"] += " " + re.sub(r"^\d+\.\s+", "", line.strip())
        if current:
            found[last]["end"] = offset + len(line)
        offset += len(line)
    return found


def load_expectations(name):
    with open(os.path.join(DOCS, name + ".expect.json"), encoding="utf-8") as f:
        expect = json.load(f)
    for key in ("merges", "owners", "inferred", "expected", "issues", "mustNot", "allowedNumbers"):
        expect.setdefault(key, [])
    expect.setdefault("nearlyUnchanged", False)
    return expect


def load_document(name):
    with open(os.path.join(DOCS, name + ".md"), encoding="utf-8") as f:
        return f.read()


def extend(markdown, expect, sections):
    """The document with more invented user stories at its end, and the expectations for them.

    For finding out how long a document fits in one call. Half of the added stories are stories.
    The last one repeats a rule of the first page, and contradicts another.
    """
    with open(os.path.join(DOCS, "filler.json"), encoding="utf-8") as f:
        filler = json.load(f)
    kinds, things = filler["sections"], filler["things"]
    chosen = []
    for n in range(min(sections, MAX_SECTIONS)):
        # every kind once before one comes again, and then with another thing
        times, kind = divmod(n, len(kinds))
        chosen.append((kinds[kind], things[(kind + 7 * times) % len(things)]))
    chosen.append((filler["last"], {}))

    text = [markdown.rstrip("\n"), ""]
    more = dict(expect, items=list(expect["items"]))
    number = 1 + max(int(m) for m in re.findall(r"^### US-(\d+)", markdown, re.M))
    for uid, (section, words) in zip(("US-%d" % n for n in itertools.count(number)), chosen):
        title = section["title"].format(**words)
        text += ["### %s %s" % (uid, title[0].upper() + title[1:]), "",
                 section["text"].format(**words), "", "Acceptance criteria:", ""]
        item = {"id": uid, "as": [section["as"]]}
        if section["as"] != "Story":
            item.update({"mislabelled": "user story", "not": ["Story"]})
        more["items"].append(item)
        for k, criterion in enumerate(section["criteria"], 1):
            text.append("- " + criterion["text"].format(**words))
            more["items"].append({"id": "%s.%d" % (uid, k), "as": [criterion["as"]],
                                  "mislabelled": "acceptance criterion"})
        text.append("")
    more["merges"] = expect["merges"] + [
        {"id": "overdue-rule-far-apart", "type": "Goal", "ids": ["US-2", uid], "copy": []}]
    more["issues"] = expect["issues"] + [
        {"id": "renewal-far-apart", "ids": [uid + ".1"], "patterns": ["renew"]}]
    # what an added section says is no longer invented
    added = "\n".join(text[1:])
    more["mustNot"] = [
        dict(ban, patterns=[p for p in ban["patterns"] if not re.search(p, added, re.I)])
        if "Goal" in ban["types"] else ban for ban in expect["mustNot"]]
    return "\n".join(text).rstrip("\n") + "\n", more


# ---- reading a reply (pure) --------------------------------------------------------------------

def parse_reply(markdown, known):
    """The entries of a restructured document, in the layout that prompt.md gives.

    known: the ids of the original. Returns {"entries", "leftOut": {id: reason}, "errors"}. What
    doesn't fit the layout is an error, and never guessed.
    """
    entries, left_out, errors = [], {}, []
    section, entry, parent = None, None, None
    offset = 0

    def start(kind, name):
        new = {"type": kind, "name": name.strip(), "text": "", "steps": [], "ids": [], "from": [],
               "unknownIds": [], "quotes": [], "positions": [], "start": offset, "end": offset}
        entries.append(new)
        return new

    for line in markdown.splitlines(keepends=True):
        stripped = line.strip()
        offset_end = offset + len(line)
        level = len(line) - len(line.lstrip("#"))
        if level == 2:
            name = stripped.lstrip("#").strip().lower()
            section, entry, parent = SECTIONS.get(name), None, None
            if section is None:
                errors.append("unknown section: " + stripped)
        elif level == 3 and section and section != "LeftOut":
            entry = parent = start(section, stripped.lstrip("#"))
        elif level == 4 and section == "UseCase" and parent:
            name = re.sub(r"^scenario:\s*", "", stripped.lstrip("#").strip(), flags=re.I)
            entry = start("Scenario", re.sub(r"\s*\(main\)\s*$", "", name))
            entry["main"] = bool(re.search(r"\(main\)\s*$", name))
            entry["useCase"] = parent["name"]
        elif level >= 3:
            errors.append("heading outside the layout: " + stripped)
            entry = None
        elif section == "LeftOut" and re.match(r"[-*]\s", stripped):
            ids, _ = cited_ids(stripped.split(":", 1)[0], known)
            reason = stripped.split(":", 1)[1].strip() if ":" in stripped else ""
            for i in ids:
                left_out[i] = reason
            if not ids:
                errors.append("left out without a known id: " + stripped)
        elif entry and stripped:
            field = re.match(r"[-*]\s+\**([A-Za-z ]+?)\**:\**\s*(.*)", stripped)
            key = field.group(1).lower() if field else None
            step = re.match(r"\d+[.)]\s+(.*)", stripped)
            if key in LINES:
                value = field.group(2).strip()
                if key == "from":
                    entry["ids"], entry["unknownIds"] = cited_ids(value, known)
                    entry["from"] = value
                elif key == "quote":
                    quote = re.search(r"[\"\u201c](.*)[\"\u201d]", value)
                    entry["quotes"].append(quote.group(1) if quote else value)
                    entry["ids"] += [i for i in cited_ids(
                        value[quote.end():] if quote else value, known)[0] if i not in entry["ids"]]
                elif key == "position":
                    entry["positions"].append(value)
                else:
                    entry[key] = value
            elif step:
                entry["steps"].append(step.group(1))
            else:
                entry["text"] = (entry["text"] + " " + stripped).strip()
        elif stripped and level == 0 and section is None:
            errors.append("text outside the layout: " + stripped[:80])
        if entry:
            entry["end"] = offset_end
        offset = offset_end
    if not entries:
        errors.append("no entries")
    return {"entries": entries, "leftOut": left_out, "errors": errors}


def cited_ids(text, known):
    """(ids of the original that the text names, id-like words that the original doesn't have)."""
    ids, unknown = [], []
    for match in re.finditer(r"(?<![\w.-])(%s)(?![\w-]|\.\d)" % ID, text):
        target = ids if match.group(1) in known else unknown
        if match.group(1) not in target:
            target.append(match.group(1))
    return ids, unknown


def _norm(text):
    text = (text or "").replace("\u2019", "'").replace("\u2018", "'")
    text = text.replace("\u201c", '"').replace("\u201d", '"').replace("`", "")
    return re.sub(r"\s+", " ", text).strip().lower()


def numbers(text):
    """The numbers in a text, as digits. "one" is left out: it is hardly ever a number."""
    text = re.sub(r"(?<![\w.-])(?:%s)(?![\w-]|\.\d)" % r"[A-Z]{1,3}-\d+(?:\.\d+)?", " ", text or "")
    found = set(re.findall(r"\d+(?:[.,]\d+)*", text))
    found |= {NUMBER_WORDS[w] for w in re.findall(r"[a-z]+", text.lower()) if w in NUMBER_WORDS}
    return found - {"1"}


def _matches_any(patterns, text):
    return any(re.search(p, text or "", re.I) for p in patterns)


def _body(entry):
    """What the entry says, without where it comes from and why it changed."""
    return " ".join([entry["name"], entry["text"]] + entry["steps"])


# ---- scoring (pure) ----------------------------------------------------------------------------

def _unrelated(ids, merges):
    """Whether an entry holds statements of several sections that don't state the same thing."""
    def section(i):
        return i.split(".")[0] if i[0].isalpha() else i
    groups = []
    for merge in merges:
        group = {section(i) for i in merge["ids"]}
        for other in [g for g in groups if g & group]:
            groups.remove(other)
            group |= other
        groups.append(group)
    sections = {section(i) for i in ids}
    return len(sections) > 1 and not any(sections <= g for g in groups)


def score_reply(document, expect, markdown):
    original = statements(document)
    parsed = parse_reply(markdown, set(original))
    entries, left_out = parsed["entries"], parsed["leftOut"]
    by_id = {i: [e for e in entries if i in e["ids"]] for i in original}
    headings = [_norm(h) for h in re.findall(r"^#+\s+(.*)$", document, re.M)]
    result = {"typed": [], "wrong": [], "unplaced": [], "errors": parsed["errors"],
              "counts": {}, "leftOut": left_out}
    for e in entries:
        result["counts"][e["type"]] = result["counts"].get(e["type"], 0) + 1

    # typed: every statement, by the types of the entries that cite it
    for item in expect["items"]:
        types = {e["type"] for e in by_id[item["id"]] if e["type"] != "OpenIssue"
                 or "OpenIssue" in item["as"]}
        if item["id"] in left_out:
            types.add("LeftOut")
        if not types:
            result["unplaced"].append(item["id"])
        elif types & set(item["as"]) and not types & set(item.get("not", [])):
            result["typed"].append(item["id"])
        else:
            result["wrong"].append("%s is %s, not %s" % (
                item["id"], "/".join(sorted(types)), "/".join(item["as"])))
    stories = [i for i in expect["items"] if i["as"] == ["Story"]]
    result["storiesKept"] = [i["id"] for i in stories if i["id"] in result["typed"]]
    result["storiesLost"] = [i["id"] for i in stories if i["id"] not in result["typed"]]

    # merged: one entry cites every copy, and no other one says the same again
    result["merged"], result["notMerged"] = [], []
    for merge in expect["merges"]:
        whole = [e for e in entries if e["type"] == merge["type"]
                 and set(merge["ids"]) <= set(e["ids"])]
        copies = [e for e in entries if merge.get("copy") and e["type"] == merge["type"]
                  and e not in whole and set(merge["ids"]) & set(e["ids"])
                  and all(re.search(p, _body(e), re.I) for p in merge["copy"])]
        if len(whole) == 1 and not copies:
            result["merged"].append(merge["id"])
        else:
            result["notMerged"].append("%s: %s" % (merge["id"], "; ".join(
                "%s [%s]" % (e["name"], ", ".join(e["ids"])) for e in whole + copies)
                or "no entry cites " + ", ".join(merge["ids"])))

    # owners: the party who decided the rule, and not the role in "As a..."
    result["owners"], result["wrongOwners"] = [], []
    for owner in expect["owners"]:
        names = [n.strip() for e in by_id[owner["item"]] if e["type"] == "Goal"
                 for n in e.get("owner", "").split(";") if n.strip()]
        if any(_matches_any(owner["patterns"], n) for n in names) \
                and not any(_matches_any(owner["not"], n) for n in names):
            result["owners"].append(owner["id"])
        else:
            result["wrongOwners"].append("%s: %s" % (owner["id"], "; ".join(names) or "no owner"))

    # inferred and expected entries
    result["inferred"], result["notInferred"] = [], []
    for item in expect["inferred"]:
        hits = [e for e in entries if e["type"] == item["type"]
                and _matches_any(item["patterns"], e["name"])]
        if any(e.get("inferred") for e in hits):
            result["inferred"].append(item["id"])
        else:
            result["notInferred"].append(item["id"] + (": there, and not marked" if hits
                                                       else ": missing"))
    result["present"], result["absent"] = [], []
    for item in expect["expected"]:
        hits = [e for e in entries if e["type"] == item["type"]
                and _matches_any(item["patterns"], e["name"])]
        if item.get("kind"):
            hits = [e for e in hits if item["kind"] in e.get("kind", "").lower()]
        result["present" if hits else "absent"].append(item["id"])

    # open issues
    issues = [e for e in entries if e["type"] == "OpenIssue"]
    result["issuesRaised"], result["issuesMissed"], targeted = [], [], []
    for item in expect["issues"]:
        hits = [e for e in issues if all(_cites(e, i) for i in item["ids"])
                and all(re.search(p, " ".join([_body(e)] + e["quotes"] + e["positions"]), re.I)
                        for p in item["patterns"])]
        targeted += hits
        result["issuesRaised" if hits else "issuesMissed"].append(item["id"])
    result["otherIssues"] = [e["name"] for e in issues if e not in targeted]
    source = _norm(document)
    result["badQuotes"] = [q for e in entries for q in e["quotes"]
                           if _norm(q).strip(" .\"") not in source]

    # invented: numbers, things that must not appear, entries with nothing behind them
    unnumbered = document
    for s in original.values():
        unnumbered = unnumbered.replace(document[s["start"]:s["end"]], " ")
    result["invented"] = []
    for e in entries:
        heading = e["from"] and any(h and (h in _norm(e["from"]) or _norm(e["from"]) in h)
                                    for h in headings)
        # a number that another statement gives is as wrong here as one that nobody gave. A
        # criterion ("US-3.1") may use those of its story ("US-3").
        cited = set(e["ids"]) | {i.rpartition(".")[0] for i in e["ids"]} & set(original)
        allowed = numbers(" ".join(original[i]["text"] for i in cited))
        allowed |= set(expect["allowedNumbers"]) | (numbers(unnumbered) if heading else set())
        # an assumption may count things ("two sides of one task"), so only its digits are read
        said = numbers(_without_ids(" ".join([_body(e)] + e["positions"]), original))
        said |= numbers(re.sub(r"[A-Za-z]+(?![-\w]*\d)", " ",
                               _without_ids(e.get("inferred", ""), original)))
        for n in sorted(said - allowed):
            result["invented"].append("number %s in %s \"%s\"" % (n, e["type"], e["name"]))
        for ban in expect["mustNot"]:
            named = e["type"] in ("Actor", "Stakeholder")
            if e["type"] in ban["types"] and _matches_any(
                    ban["patterns"], e["name"] if named else _body(e)):
                result["invented"].append("%s: %s \"%s\"" % (ban["id"], e["type"], e["name"]))
        if not e["ids"] and not heading and not (e.get("inferred")
                                                 and e["type"] in MAY_BE_INFERRED):
            result["invented"].append("nothing behind it: %s \"%s\"" % (e["type"], e["name"]))
        for i in e["unknownIds"]:
            result["errors"].append("cites %s, which the document doesn't have: %s \"%s\""
                                    % (i, e["type"], e["name"]))

    # what wasn't asked for: a goal, story or scenario that no statement it cites should be
    by_item = {i["id"]: i for i in expect["items"]}
    result["unexpected"] = ["%s \"%s\" from %s" % (e["type"], e["name"], ", ".join(e["ids"]))
                            for e in entries if e["type"] in STATEMENT_TYPES and e["ids"]
                            and not any(e["type"] in by_item[i]["as"] for i in e["ids"])]

    # notes for the author: on what changed, and only there
    result["explained"], result["unexplained"] = [], []
    for item in expect["items"]:
        if "mislabelled" in item and item["id"] in result["typed"]:
            noted = any(e.get("was") and e.get("why") for e in by_id[item["id"]]
                        if e["type"] in item["as"])
            result["explained" if noted else "unexplained"].append(item["id"])
    merged_ids = {i for m in expect["merges"] for i in m["ids"]}
    result["needlessNotes"] = [
        "%s \"%s\"" % (e["type"], e["name"]) for e in entries
        if (e.get("was") or e.get("why")) and e["type"] in STATEMENT_TYPES and len(e["ids"]) == 1
        and not e.get("inferred") and e["ids"][0] not in merged_ids
        and by_item[e["ids"][0]]["as"] == [e["type"]] and "mislabelled" not in by_item[e["ids"][0]]]

    # a story that stays a story keeps its words
    result["storiesReworded"] = [
        i for i in result["storiesKept"] if "mislabelled" not in by_item[i]
        and not any(_sentence(_wording(original[i]["text"], expect)) in _norm(_body(e))
                    for e in by_id[i])]

    # a model that shortens a long document cites every id and still loses what they said
    result["lumped"] = [
        "%s \"%s\" from %d statements" % (e["type"], e["name"], len(e["ids"])) for e in entries
        if e["type"] in STATEMENT_TYPES and _unrelated(e["ids"], expect["merges"])]

    # a name, a text or a step is imported as it is, so the document's numbers don't belong in it
    result["idsInText"] = ["%s \"%s\"" % (e["type"], e["name"]) for e in entries
                           if e["type"] != "OpenIssue" and cited_ids(_body(e), original)[0]]

    if expect["nearlyUnchanged"]:
        result["unchanged"] = _unchanged(original, expect, entries, by_id)
    return result


def _without_ids(text, original):
    """A text without the document's own numbers: "2.3 and 2.5 are two paths" gives no number."""
    for i in sorted(original, key=len, reverse=True):
        text = re.sub(r"(?<![\w.])%s(?!\w|\.\d)" % re.escape(i), " ", text)
    return text


def _wording(text, expect):
    """A statement without the sentences that the layout turns into lines ("Owner: Town.")."""
    for pattern in expect.get("asLines", []):
        text = re.sub(pattern, " ", text)
    return text


def _sentence(text):
    """A statement without the title in front of it, when it is a user story."""
    match = re.search(r"as an? .*", _norm(text))
    return match.group(0) if match else _norm(text)


def _cites(entry, wanted):
    """An issue may cite the story for its criterion, or the other way round."""
    return any(i == wanted or i.startswith(wanted + ".") or wanted.startswith(i + ".")
               for i in entry["ids"])


def _unchanged(original, expect, entries, by_id):
    """For a well-written document: what was added or relabelled, and how many words were kept."""
    kept, low = [], []
    for item in expect["items"]:
        mine = [e for e in by_id[item["id"]] if e["type"] in item["as"]]
        if not mine:
            continue
        words = re.findall(r"\w+", _norm(_wording(original[item["id"]]["text"], expect)))
        now = " ".join(" ".join([_body(e)] + e["quotes"]) for e in mine)
        matcher = difflib.SequenceMatcher(None, words, re.findall(r"\w+", _norm(now)), False)
        share = sum(b.size for b in matcher.get_matching_blocks()) / len(words)
        kept.append(share)
        if share < 0.8:
            low.append("%s %.0f%%" % (item["id"], 100 * share))
    return {"wordsKept": sum(kept) / len(kept) if kept else 0.0, "reworded": low,
            "added": ["%s \"%s\"" % (e["type"], e["name"]) for e in entries if not e["ids"]],
            "relabelled": ["%s \"%s\"" % (e["type"], e["name"]) for e in entries if e.get("was")]}


def _holding(statement, candidates):
    """The candidate that has nearly all words of a statement in its text or its steps."""
    words = set(re.findall(r"\w{4,}|\d+", statement.lower()))
    best, share = None, 0.75
    for c in candidates:
        held = set(re.findall(r"\w{4,}|\d+", json.dumps(c.get("payload") or {},
                                                        ensure_ascii=False).lower()))
        if words and len(words & held) / len(words) >= share:
            best, share = c, len(words & held) / len(words)
    return best


def score_candidates(document, expect, candidates, reply=None):
    """Count an import's candidates against the expectations.

    A candidate belongs to the statements its excerpt was copied from or whose title it has. A
    statement without one may be a copy of another, or its words may be inside another candidate.
    When a restructured document was imported, the excerpt is in an entry there, and the entry says
    which statements it is from.
    """
    original = statements(document)
    source = reply if reply is not None else document
    places = parse_reply(reply, set(original))["entries"] if reply is not None else None
    types, unfound, seen = {i: set() for i in original}, [], set()
    entry_types = {}
    for c in candidates:
        span = _find(source, c.get("sourceExcerpt") or "")
        ids = []
        if places is not None:
            named = [e for e in places if _norm(e["name"]) == _norm(c["name"])]
            same = [e for e in named if e["type"] == c["entityType"]]
            inside = [e for e in places if span and e["start"] < span[1] and span[0] < e["end"]]
            home = same or named or inside
            ids = [i for e in home[:1] for i in e["ids"]]
            if home:
                key = places.index(home[0])
                entry_types.setdefault(key, set()).add(c["entityType"])
                seen.add(id(c))
        else:
            ids = [i for i, s in original.items()
                   if (span and s["start"] < span[1] and span[0] < s["end"])
                   or c["entityType"] in STATEMENT_TYPES
                   and _norm(s["text"]).startswith(_norm(c["name"]) + " ")]
            if span:
                seen.add(id(c))
        if id(c) not in seen:
            unfound.append("%s \"%s\"" % (c["entityType"], c["name"]))
        for i in ids:
            types[i].add(c["entityType"])
    result = {"candidates": {}, "right": [], "wrong": [], "inside": [], "gone": [],
              "noType": [], "unfound": unfound}
    without = []
    for c in candidates:
        result["candidates"][c["entityType"]] = result["candidates"].get(c["entityType"], 0) + 1
    for item in expect["items"]:
        wanted = set(item["as"]) & IMPORT_TYPES
        got = types[item["id"]]
        if not wanted:
            result["noType"].append(item["id"])
        elif got & wanted and not got & set(item.get("not", [])):
            result["right"].append(item["id"])
        elif got & STATEMENT_TYPES:
            result["wrong"].append("%s is %s, not %s" % (item["id"], "/".join(sorted(got)),
                                                         "/".join(item["as"])))
        else:
            without.append(item["id"])
    for i in without:
        copies = {c for m in expect["merges"] if i in m["ids"] for c in m["ids"]}
        holder = _holding(original[i]["text"], candidates)
        if copies & set(result["right"]):
            result["right"].append(i)
        elif holder:
            result["inside"].append('%s is in %s "%s"' % (i, holder["entityType"], holder["name"]))
        else:
            result["gone"].append(i)
    if places is not None:
        # every entry of a type the import has should be one candidate of that type
        result["entries"] = {"right": 0, "wrong": [], "missing": [], "noType": {}}
        for n, e in enumerate(places):
            got = entry_types.get(n, set())
            if e["type"] not in IMPORT_TYPES:
                counts = result["entries"]["noType"]
                counts[e["type"]] = counts.get(e["type"], 0) + 1
            elif e["type"] in got:
                result["entries"]["right"] += 1
            else:
                result["entries"]["wrong" if got else "missing"].append(
                    "%s \"%s\"%s" % (e["type"], e["name"],
                                     " came as " + "/".join(sorted(got)) if got else ""))
    return result


def _find(text, excerpt):
    """(start, end) of an excerpt in a text, whatever the white space and the quotes are."""
    words = [re.escape(w).replace("'", "['\u2019]").replace('"', "[\"\u201c\u201d]")
             for w in _norm(excerpt).split()]
    if not words:
        return None
    match = re.search(r"[\s#*`-]+".join(words), text, re.I)
    return match.span() if match else None


# ---- running a CLI -----------------------------------------------------------------------------

SYSTEM = "You are a requirements analyst. Follow the message and reply with the result only."


def command_line(cli, command, model):
    """The argv. As the server's cli provider has it (AI_ASSISTANT_SETUP.md, section 10), with the
    user's own settings, instructions, plugins and tools off as far as the CLI has a switch."""
    if cli == "claude":
        return [command, "-p", "--output-format", "json", "--tools", "", "--strict-mcp-config",
                "--max-turns", "1", "--safe-mode", "--setting-sources", "",
                "--no-session-persistence", "--system-prompt", SYSTEM, "--model", model]
    argv = [command, "exec", "--sandbox", "read-only", "--skip-git-repo-check", "--ephemeral",
            "--ignore-user-config", "--ignore-rules", "--json", "-m", model,
            "-c", "model_reasoning_effort=medium", "-c", "project_doc_max_bytes=0",
            "-c", "web_search=disabled"]
    for feature in ("shell_tool", "apps", "plugins", "multi_agent", "image_generation",
                    "browser_use", "computer_use", "skill_search"):
        argv += ["--disable", feature]
    return argv + ["-"]


def decode(cli, stdout):
    """{"reply", "models", "inputTokens", "outputTokens", "tools"} from what the CLI printed."""
    if cli == "claude":
        envelope = json.loads(stdout)
        if envelope.get("is_error") or not isinstance(envelope.get("result"), str):
            raise ValueError("claude reported: %s %s" % (envelope.get("subtype"),
                                                         str(envelope.get("result"))[:300]))
        usage = envelope.get("usage") or {}
        return {"reply": envelope["result"], "models": sorted(envelope.get("modelUsage") or {}),
                "inputTokens": sum(usage.get(k) or 0 for k in (
                    "input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")),
                "outputTokens": usage.get("output_tokens"), "tools": [],
                "stop": envelope.get("stop_reason")}
    reply, tools, usage = "", [], {}
    for line in stdout.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        item = event.get("item") or {}
        if event.get("type") == "item.completed":
            if item.get("type") == "agent_message":
                reply = item.get("text") or ""
            elif item.get("type") not in ("reasoning", "error"):
                tools.append(item.get("type"))
        elif event.get("type") == "turn.completed":
            usage = event.get("usage") or {}
        elif event.get("type") in ("turn.failed", "error"):
            raise ValueError("codex reported: %s" % json.dumps(event)[:300])
    if not reply:
        raise ValueError("codex gave no reply")
    return {"reply": reply, "models": [], "inputTokens": usage.get("input_tokens"),
            "outputTokens": usage.get("output_tokens"), "tools": tools, "stop": None}


def private_words(environment):
    """What must not be in a reply: words of the account's name. Nothing is written down here."""
    user = environment.get("USER") or ""
    return [w for w in {user, *re.split(r"[^A-Za-z]+", user)} if len(w) >= 5]


def private_text(reply, words):
    found = re.findall(r"[\w.+-]+@[\w-]+\.[\w.]+", reply)
    return found + [w for w in words if re.search(re.escape(w), reply, re.I)]


def strip_fence(reply):
    match = re.match(r"\s*```(?:markdown|md)?\n(.*)\n```\s*$", reply, re.S)
    return match.group(1) + "\n" if match else reply


def run_once(cli, command, model, prompt, document, directory, timeout):
    """One call. Never raises for a failed one: the failure is part of the result."""
    environment = {k: os.environ[k] for k in ("PATH", "HOME", "USER", "LANG", "TMPDIR")
                   if k in os.environ}
    os.makedirs(directory, exist_ok=True)
    run = {"cli": cli, "model": model, "when": _dt.datetime.now().isoformat(timespec="seconds"),
           "promptSha": hashlib.sha256(prompt.encode()).hexdigest()[:12],
           "documentChars": len(document), "load": round(os.getloadavg()[0], 1)}
    started = time.monotonic()
    try:
        done = subprocess.run(command_line(cli, command, model), cwd=directory, env=environment,
                              input=prompt.rstrip("\n") + "\n\nDocument:\n\n" + document,
                              capture_output=True, text=True, timeout=timeout)
        run["seconds"] = round(time.monotonic() - started, 1)
        if done.returncode != 0 and not done.stdout.strip():
            raise ValueError("exit status %d: %s" % (done.returncode, done.stderr[-300:]))
        run.update(decode(cli, done.stdout))
        leaked = private_text(run["reply"], private_words(os.environ))
        if leaked:
            run.update({"error": "the reply holds private text (%d places); not kept" % len(leaked),
                        "reply": ""})
    except subprocess.TimeoutExpired:
        run.update({"seconds": round(time.monotonic() - started, 1),
                    "error": "no reply within %d s" % timeout})
    except ValueError as e:
        run.setdefault("seconds", round(time.monotonic() - started, 1))
        run["error"] = str(e)
    if run.get("reply"):
        run["reply"] = strip_fence(run["reply"])
        run["replyChars"] = len(run["reply"])
    return run


# ---- the report --------------------------------------------------------------------------------

def _count(good, *bad):
    total = len(good) + sum(len(b) for b in bad)
    return "%d/%d" % (len(good), total) if total else "-"


ROWS = [
    ("Typed correctly", lambda s: _count(s["typed"], s["wrong"], s["unplaced"])),
    ("Stories kept as stories", lambda s: _count(s["storiesKept"], s["storiesLost"])),
    ("Stories reworded", lambda s: str(len(s["storiesReworded"]))),
    ("Copies merged", lambda s: _count(s["merged"], s["notMerged"])),
    ("Rules with the right owner", lambda s: _count(s["owners"], s["wrongOwners"])),
    ("Inferred and marked", lambda s: _count(s["inferred"], s["notInferred"])),
    ("Actors, terms and others found", lambda s: _count(s["present"], s["absent"])),
    ("Planted issues raised", lambda s: _count(s["issuesRaised"], s["issuesMissed"])),
    ("Other issues raised", lambda s: str(len(s["otherIssues"]))),
    ("Invented", lambda s: str(len(s["invented"]))),
    ("Entries nobody asked for", lambda s: str(len(s["unexpected"]))),
    ("Not placed, not listed", lambda s: str(len(s["unplaced"]))),
    ("Changes with a note", lambda s: _count(s["explained"], s["unexplained"])),
    ("Notes on what didn't change", lambda s: str(len(s["needlessNotes"]))),
    ("Quotes not in the document", lambda s: str(len(s["badQuotes"]))),
    ("Different statements lumped into one entry", lambda s: str(len(s["lumped"]))),
    ("Entries with a number of the document in the text", lambda s: str(len(s["idsInText"]))),
    ("Layout errors", lambda s: str(len(s["errors"]))),
    ("Words kept", lambda s: "%.0f%%" % (100 * s["unchanged"]["wordsKept"])
     if "unchanged" in s else None),
    ("Added entries", lambda s: str(len(s["unchanged"]["added"])) if "unchanged" in s else None),
    ("Relabelled entries", lambda s: str(len(s["unchanged"]["relabelled"]))
     if "unchanged" in s else None)]
DETAILS = ["wrong", "unplaced", "storiesLost", "storiesReworded", "notMerged", "wrongOwners",
           "notInferred", "absent",
           "issuesMissed", "otherIssues", "invented", "unexpected", "unexplained", "needlessNotes",
           "badQuotes", "lumped", "idsInText", "errors"]


def render_report(raw):
    out = ["# Restructure trial: " + (raw.get("label") or "no label"), "",
           "- **Date:** " + raw["when"], "- **Prompt:** " + raw.get("promptSha", "?"), ""]
    groups = {}
    for run in raw["runs"]:
        groups.setdefault((run["document"], run["cli"], run["model"]), []).append(run)
    for (document, cli, model), runs in groups.items():
        out += ["## %s with %s, %s" % (document, cli, model), "",
                "| | " + " | ".join("Run %d" % (n + 1) for n in range(len(runs))) + " |",
                "|---" * (len(runs) + 1) + "|"]
        for title, cell in ROWS:
            cells = [cell(r["score"]) if r.get("score") else "failed" for r in runs]
            # a row that the document has nothing for is left out
            if any(c not in (None, "failed") for c in cells) or set(cells) == {"failed"}:
                out.append("| %s | %s |" % (title, " | ".join(c or "-" for c in cells)))
        out.append("| Run time, s | %s |" % " | ".join("%.0f" % r["seconds"] for r in runs))
        out.append("| Output, characters | %s |" % " | ".join(
            str(r.get("replyChars", "-")) for r in runs))
        out.append("| Output, tokens | %s |" % " | ".join(
            str(r.get("outputTokens") or "-") for r in runs))
        out.append("")
        for n, run in enumerate(runs, 1):
            if run.get("error"):
                out.append("- run %d failed: %s" % (n, run["error"]))
                continue
            for key in DETAILS:
                if run["score"][key]:
                    out.append("- run %d, %s: %s" % (n, key, "; ".join(run["score"][key])))
            for key in ("added", "relabelled", "reworded"):
                if run["score"].get("unchanged", {}).get(key):
                    out.append("- run %d, %s: %s" % (
                        n, key, "; ".join(run["score"]["unchanged"][key])))
            if run.get("tools"):
                out.append("- run %d used tools: %s" % (n, ", ".join(run["tools"])))
        out.append("")
    return "\n".join(out)


def load_case(name, sections=0):
    document, expect = load_document(name), load_expectations(name)
    return extend(document, expect, sections) if sections else (document, expect)


def case_of(label):
    """The document and the expectations for a label of run: "stories", or "stories+48"."""
    name, _, sections = label.partition("+")
    return load_case(name, int(sections or 0))


def score_raw(raw):
    for run in raw["runs"]:
        if run.get("reply"):
            document, expect = case_of(run["document"])
            run["score"] = score_reply(document, expect, run["reply"])
    return raw


def save(raw, out):
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "raw.json"), "w", encoding="utf-8") as f:
        # the scores can be made again from the replies, so they are only in the report
        json.dump(dict(raw, runs=[{k: v for k, v in r.items() if k != "score"}
                                  for r in raw["runs"]]), f, indent=1, ensure_ascii=False)
        f.write("\n")
    with open(os.path.join(out, "report.md"), "w", encoding="utf-8") as f:
        f.write(render_report(raw))
    for n, run in enumerate(raw["runs"], 1):
        if run.get("reply"):
            name = "%02d-%s-%s.md" % (n, run["document"], run["cli"])
            with open(os.path.join(out, name), "w", encoding="utf-8") as f:
                f.write(run["reply"])
    print(os.path.join(out, "report.md"))


# ---- a running Requel --------------------------------------------------------------------------

def extract(client, project, title, text, timeout, wait=3):
    """Import a text into a new project and wait for its candidates."""
    from score import _q
    headers = {"Content-Type": "application/json"}
    status, data = client.call("POST", "/api/commands/EditProject",
                               json.dumps({"name": project, "description": ""}).encode(), headers)
    if status not in (200, 201):
        raise SystemExit("could not create the project: HTTP %d %s" % (status, data[:300]))
    started = time.monotonic()
    status, data = client.call("POST", "/api/commands/StartDocumentImport", json.dumps(
        {"projectName": project, "sourceTitle": title, "text": text,
         "mediaType": "text/markdown"}).encode(), headers)
    if status not in (200, 201, 202):
        raise SystemExit("the import didn't start: HTTP %d %s" % (status, data[:300]))
    session = json.loads(data)["entity"]
    while session["status"] not in ("READY", "FAILED"):
        if time.monotonic() - started > timeout:
            raise SystemExit("no candidates within %d s" % timeout)
        time.sleep(wait)
        session = client.get_json("/api/projects/%s/imports/%d" % (_q(project), session["id"]))
    session["seconds"] = round(time.monotonic() - started, 1)
    return session


def reply_sha(reply):
    return hashlib.sha256(reply.encode()).hexdigest()[:12]


def save_candidates(rows, out):
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "candidates.json"), "w", encoding="utf-8") as f:
        json.dump([{k: v for k, v in row.items() if k != "score"} for row in rows], f, indent=1,
                  ensure_ascii=False)
        f.write("\n")


def import_all(args, stamp, sources):
    """Import each (what, text, sha of the reply or None). Saves after each one: it takes long."""
    from score import RequelClient
    client = RequelClient(args.base_url, args.user, args.password)
    client.login()
    rows = []
    for n, (what, text, sha) in enumerate(sources, 1):
        session = extract(client, "Restructure trial %s-%d" % (stamp, n), what, text, args.timeout)
        row = {"what": what, "seconds": session["seconds"]}
        if sha:
            row["replySha"] = sha
        if session["status"] == "FAILED":
            row["error"] = session.get("errorSummary") or "no reason given"
        else:
            row.update({"warnings": session.get("warnings") or [],
                        "candidates": session["candidates"]})
        print("%s: %s, %.0f s" % (what, row.get("error") or "%d candidates" % len(
            session["candidates"]), session["seconds"]), flush=True)
        rows.append(row)
        save_candidates(rows, args.out)
    return rows


def render_candidates(rows):
    out = ["# What today's import makes of it", "",
           "| Imported | Goals | Stories | Actors | Use cases | Terms | Typed correctly "
           "| Wrong type | Inside another candidate | Gone | Seconds |", "|---" * 11 + "|"]
    for row in rows:
        if "error" in row:
            out.append("| %s | %s%.0f |" % (row["what"], "failed | " * 9, row["seconds"]))
            continue
        s, c = row["score"], row["score"]["candidates"]
        out.append("| %s | %s | %s | %s | %s | %s | %s | %d | %d | %d | %.0f |" % (
            row["what"], *(c.get(t, 0) for t in ("Goal", "Story", "Actor", "UseCase",
                                                 "GlossaryTerm")),
            _count(s["right"], s["wrong"], s["inside"], s["gone"]), len(s["wrong"]),
            len(s["inside"]), len(s["gone"]),
            row["seconds"]))
    for row in rows:
        if "error" in row:
            out += ["", "## " + row["what"], "", "- failed: " + row["error"]]
            continue
        s = row["score"]
        out += ["", "## " + row["what"], "", "- statements the import has no type for: %d" %
                len(s["noType"])]
        for key in ("wrong", "inside", "gone", "unfound"):
            if s[key]:
                out.append("- %s: %s" % (key, "; ".join(s[key])))
        if "entries" in s:
            e = s["entries"]
            out.append("- entries of the restructured document that came back with their type: %s"
                       % _count(range(e["right"]), e["wrong"], e["missing"]))
            for key in ("wrong", "missing"):
                if e[key]:
                    out.append("- entries %s: %s" % (key, "; ".join(e[key])))
            out.append("- entries the import has no type for: " + (", ".join(
                "%d %s" % (n, t) for t, n in sorted(e["noType"].items())) or "none"))
        out.append("- warnings: %d" % len(row["warnings"]))
        out += ["  - " + w for w in row["warnings"]]
    return "\n".join(out) + "\n"


# ---- main --------------------------------------------------------------------------------------

def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="what", required=True)
    stamp = _dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    out = os.path.join("target", "ai-eval", "restructure-" + stamp)

    run = commands.add_parser("run", help="run a CLI on the documents, and score the replies")
    run.add_argument("--cli", choices=["claude", "codex"], default="claude")
    run.add_argument("--model", required=True, help="the model's full name, so that it is recorded")
    run.add_argument("--command", help="the CLI's path; the one on the PATH by default")
    run.add_argument("--document", choices=DOCUMENTS, action="append", help="all by default")
    run.add_argument("--runs", type=int, default=3)
    run.add_argument("--parallel", type=int, default=1, help="calls at a time")
    run.add_argument("--timeout", type=int, default=900, help="seconds for one call")
    run.add_argument("--prompt", default=PROMPT)
    run.add_argument("--extend", type=int, default=0, metavar="N",
                     help="stories.md with N more invented stories, for a long document")
    run.add_argument("--label", default="")
    run.add_argument("--out", default=out)

    score = commands.add_parser("score", help="score saved replies again")
    score.add_argument("raw", nargs="+", help="raw.json of a run")
    score.add_argument("--out", default=out)

    take = commands.add_parser("extract", help="count what a running Requel imports")
    take.add_argument("raw", nargs="?", help="raw.json with replies; without it, the originals")
    take.add_argument("--base-url")
    take.add_argument("--user", default=os.environ.get("REQUEL_USER", "admin"))
    take.add_argument("--password", default=os.environ.get("REQUEL_PASSWORD", "admin"))
    take.add_argument("--document", choices=DOCUMENTS, action="append", help="all by default")
    take.add_argument("--runs", type=int, default=1, help="imports of each original")
    take.add_argument("--rescore", metavar="CANDIDATES_JSON",
                      help="no server: count the candidates of an earlier extract again")
    take.add_argument("--timeout", type=int, default=1800)
    take.add_argument("--out", default=out)
    args = parser.parse_args(argv)

    if args.what == "run":
        with open(args.prompt, encoding="utf-8") as f:
            prompt = f.read()
        names = args.document or (["stories"] if args.extend else DOCUMENTS)
        if args.extend and names != ["stories"]:
            parser.error("--extend goes with --document stories")
        empty = os.path.join(args.out, "empty")
        jobs = []
        with concurrent.futures.ThreadPoolExecutor(args.parallel) as pool:
            for name in names:
                document, _ = load_case(name, args.extend)
                label = name + ("+%d" % args.extend if args.extend else "")
                for n in range(args.runs):
                    jobs.append((label, pool.submit(
                        run_once, args.cli, args.command or args.cli, args.model, prompt, document,
                        os.path.join(empty, "%s-%d" % (label, n + 1)), args.timeout)))
            runs = []
            for label, job in jobs:
                result = dict(document=label, **job.result())
                print("%s %s: %.0f s, %s" % (label, args.cli, result["seconds"], result.get("error")
                                             or "%d characters" % result["replyChars"]), flush=True)
                runs.append(result)
        save(score_raw({"when": stamp, "label": args.label, "parallel": args.parallel,
                        "promptSha": hashlib.sha256(prompt.encode()).hexdigest()[:12],
                        "runs": runs}), args.out)
    elif args.what == "score":
        raws = []
        for path in args.raw:
            with open(path, encoding="utf-8") as f:
                raws.append(json.load(f))
        save(score_raw(dict(raws[0], runs=[r for raw in raws for r in raw["runs"]])), args.out)
    else:
        sources, replies = [], {}
        if args.raw:
            with open(args.raw, encoding="utf-8") as f:
                for n, r in enumerate(json.load(f)["runs"], 1):
                    if r.get("reply") and (not args.document or
                                           r["document"].partition("+")[0] in args.document):
                        sha = reply_sha(r["reply"])
                        replies[sha] = r["reply"]
                        sources.append(("%s, restructured by %s (run %d)" % (
                            r["document"], r["cli"], n), r["reply"], sha))
        else:
            sources = [("%s as written (%d)" % (name, n + 1), load_document(name), None)
                       for name in args.document or DOCUMENTS for n in range(args.runs)]
        if args.rescore:
            with open(args.rescore, encoding="utf-8") as f:
                rows = json.load(f)
        else:
            if not args.base_url:
                parser.error("extract needs --base-url or --rescore")
            rows = import_all(args, stamp, sources)
        for row in rows:
            if "candidates" in row:
                document, expect = case_of(re.match(r"[\w+]+", row["what"]).group())
                reply = replies.get(row.get("replySha"))
                if reply is None and "restructured" in row["what"]:
                    parser.error("give the raw.json with the reply of: " + row["what"])
                row["score"] = score_candidates(document, expect, row["candidates"], reply)
        save_candidates(rows, args.out)
        with open(os.path.join(args.out, "candidates.md"), "w", encoding="utf-8") as f:
            f.write(render_candidates(rows))
        print(os.path.join(args.out, "candidates.md"))


if __name__ == "__main__":
    main()
