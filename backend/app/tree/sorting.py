"""Keeps what arrives in order once you have picked your courses: it belongs to one of them, or it is research."""
from __future__ import annotations

import json
import re

from . import guide, service
from .enrol import plain
from .similar import course_alike


def _current() -> list[dict]:
    chosen = guide.current()
    return [c for c in service.list_courses() if chosen is not None and c["id"] in chosen]


def course_for(name: str) -> int | None:
    """The course of yours a folder or file group is about: the same name, or two or more matching words."""
    for course in _current():
        if plain(course["title"]) == plain(name) or (min(len(plain(course["title"]).split()), len(plain(name).split())) >= 2 and course_alike(course["title"], name)):
            return course["id"]
    return None


def new_course(name: str) -> int:
    """A course made by sorting files. Once you have picked your courses it is research, not a new course."""
    course_id = service.create_course(name, 0)["id"]
    if guide.current() is not None:
        service.set_course_status(course_id, "research")
    return course_id


def sort_topics() -> int:
    """Topics with no course: filed under one of yours if the title names it in full, otherwise research."""
    if guide.current() is None:
        return 0
    wanted = [(c["id"], set(re.findall(r"[a-z0-9]+", plain(c["title"])))) for c in _current()]
    moved = 0
    for topic in service.uncoursed_topics():
        words = set(re.findall(r"[a-z0-9]+", plain(topic["title"])))
        course_id = next((i for i, need in wanted if len(need) >= 2 and need <= words), None)
        if course_id or topic["kind"] == "school":
            service.place_topic(topic["id"], course_id, "school" if course_id else "research")
            moved += 1
    return moved


def keep(course_id: int) -> None:
    """A course you add yourself is one you are taking."""
    chosen = guide.current()
    if chosen is not None:
        guide.set_profile("current", json.dumps(sorted(chosen | {course_id})))
