"""Courses and topics that look like the same thing twice, and merging them when you say they are."""
from __future__ import annotations

import re
from difflib import SequenceMatcher
from itertools import combinations
from typing import Any

from ..backup import service as backup
from ..db import connect, repoint
from . import service

_SMALL = {"the", "a", "an", "to", "of", "and", "in", "for", "introduction"}
_ROMAN = {"i": "1", "ii": "2", "iii": "3", "iv": "4", "v": "5"}


def _split(title: str) -> tuple[list[str], set[str]]:
    """The words that carry meaning, and the numbers (which must agree)."""
    words, numbers = [], set()
    for word in re.findall(r"[a-z]+|[0-9]+", title.lower()):
        if word.isdigit() or word in _ROMAN:
            numbers.add(_ROMAN.get(word, word))
        elif word not in _SMALL:
            words.append(re.sub(r"(ing|s)$", "", word) if len(word) > 4 else word)
    return words, numbers


def _close(a: str, b: str) -> bool:
    short, long = sorted((a, b), key=len)
    return (len(short) >= 4 and long.startswith(short)) or SequenceMatcher(None, a, b).ratio() >= 0.85


def course_alike(a: str, b: str) -> bool:
    """Spelled nearly the same, shortened, or one name inside the other. You decide, so this errs towards asking."""
    (wa, na), (wb, nb) = _split(a), _split(b)
    if not wa or not wb or (na and nb and na != nb):
        return False
    short, long = sorted((wa, wb), key=len)
    return all(any(_close(w, other) for other in long) for w in short)


def topic_alike(a: str, b: str) -> bool:
    """Stricter: topics often differ by one word or one number."""
    (wa, na), (wb, nb) = _split(a), _split(b)
    if not wa or na != nb or len(wa) != len(wb):
        return False
    return SequenceMatcher(None, " ".join(sorted(wa)), " ".join(sorted(wb))).ratio() >= 0.9


def _ignored(kind: str) -> set[tuple[int, int]]:
    with connect() as conn:
        return {(r["low"], r["high"]) for r in conn.execute("SELECT low, high FROM not_same WHERE kind=?", (kind,))}


def not_same(kind: str, a: int, b: int) -> None:
    with connect() as conn:
        conn.execute("INSERT OR IGNORE INTO not_same (kind, low, high) VALUES (?,?,?)", (kind, min(a, b), max(a, b)))
        conn.commit()


def find() -> dict[str, list[dict[str, Any]]]:
    courses = [c for c in service.list_courses() if c["status"] == "active"]
    topics = [t for t in service.list_topics() if t["course_status"] == "active"]
    hidden = {t["id"] for t in service.get_tree()["hidden"]}
    count: dict[int, int] = {}
    groups: dict[tuple, list[dict[str, Any]]] = {}
    for t in topics:
        if t["id"] not in hidden:
            count[t["course_id"]] = count.get(t["course_id"], 0) + 1
            groups.setdefault((t["course_id"], t["kind"] == "research"), []).append(t)

    def pair(a: dict[str, Any], b: dict[str, Any], note_a: str, note_b: str) -> dict[str, Any]:
        return {"a": {"id": a["id"], "title": a["title"], "note": note_a}, "b": {"id": b["id"], "title": b["title"], "note": note_b}}

    skip = _ignored("course")
    course_pairs = []
    for a, b in combinations(courses, 2):
        if (min(a["id"], b["id"]), max(a["id"], b["id"])) not in skip and course_alike(a["title"], b["title"]):
            if count.get(b["id"], 0) > count.get(a["id"], 0):
                a, b = b, a  # the fuller one is offered first, as the one to keep
            course_pairs.append(pair(a, b, f"{count.get(a['id'], 0)} topics", f"{count.get(b['id'], 0)} topics"))
    skip = _ignored("topic")
    topic_pairs = [pair(a, b, a["course_title"] or a["kind"], b["course_title"] or b["kind"])
                   for group in groups.values() for a, b in combinations(group, 2)
                   if (min(a["id"], b["id"]), max(a["id"], b["id"])) not in skip and topic_alike(a["title"], b["title"])]
    return {"courses": course_pairs, "topics": topic_pairs[:100]}


def merge(kind: str, keep: int, drop: int) -> str:
    """Everything filed under `drop` moves to `keep`; `drop` is archived, not deleted. Returns the backup's name."""
    listed = service.list_courses(include_hidden=True) if kind == "course" else service.list_topics()
    if keep == drop or not {keep, drop} <= {x["id"] for x in listed}:
        raise ValueError("Choose two different ones that exist")
    saved = backup.snapshot("merge")
    links: list[tuple[int, int]] = []
    with connect() as conn:
        if kind == "topic":
            # moved separately so a merge can never make a topic its own parent, or a loop
            for row in conn.execute("SELECT parent_id, child_id FROM topic_link WHERE parent_id=? OR child_id=?", (drop, drop)).fetchall():
                links.append(tuple(keep if x == drop else x for x in (row["parent_id"], row["child_id"])))
            conn.execute("DELETE FROM topic_link WHERE parent_id=? OR child_id=?", (drop, drop))
        repoint(conn, kind, drop, keep, skip=("topic_link",))
        conn.commit()
    for parent, child in links:
        try:
            service.link_topics(parent, child)
        except ValueError:
            pass
    (service.set_course_status if kind == "course" else service.set_topic_status)(drop, "archived")
    return saved
