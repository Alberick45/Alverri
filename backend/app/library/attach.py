"""Attaching files where you are: what is linked, and the files that look like they belong."""
from __future__ import annotations

import re
from typing import Any

from ..tree import service as tree
from . import service

_SMALL = {"the", "and", "for", "with", "introduction", "chapter", "notes", "slides", "lecture", "part", "unit", "pdf", "overview", "key", "ideas", "past", "questions"}


def _words(text: str) -> set[str]:
    return {w.rstrip("s") for w in re.findall(r"[a-z]{3,}", text.lower()) if w not in _SMALL}


def view(topic_id: int | None, course_id: int | None, search: str, limit: int = 8) -> dict[str, Any]:
    topic = next((t for t in tree.list_topics() if t["id"] == topic_id), None) if topic_id else None
    course_id = course_id or (topic or {}).get("course_id")
    course = next((c for c in tree.list_courses(include_hidden=True) if c["id"] == course_id), None) if course_id else None
    if not topic and not course:
        raise ValueError("Choose a topic or a course")
    mine = service.list_topic_resources(topic_id) if topic else []
    shared = service.list_course_resources(course["id"]) if course else []
    taken = {r["id"] for r in (mine if topic else shared)}
    wanted = _words(f"{topic['title'] if topic else ''} {course['title'] if course else ''}")
    own = _words(topic["title"]) if topic else set()  # a match on the topic counts for more than one on the course
    typed = search.lower().split()
    found = []
    for r in service.list_resources():
        if r["id"] in taken:
            continue
        name = f"{r['title']} {r['path_or_url']}".lower()
        if typed:
            if all(w in name for w in typed):
                found.append((0, r["title"].lower(), r))
        else:
            score = 3 * len(wanted & _words(r["title"])) + 3 * len(own & _words(r["title"])) + len(wanted & _words(r["path_or_url"]))
            if score:
                found.append((-score, r["title"].lower(), r))
    pick = lambda r: {"id": r["id"], "title": r["title"]}
    return {"topic": [pick(r) for r in mine], "course": [pick(r) for r in shared], "course_id": course["id"] if course else None,
            "found": [pick(r) for _, _, r in sorted(found, key=lambda x: x[:2])[:limit]]}
