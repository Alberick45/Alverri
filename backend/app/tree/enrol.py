"""Which class you are in and which courses you take. Alverri asks; it does not assume."""
from __future__ import annotations

import json
import re
import tomllib
from datetime import date
from pathlib import Path
from typing import Any

from . import curriculum, guide, service

_CONFIG = Path(__file__).resolve().parents[3] / "config" / "school.toml"


def config() -> dict[str, Any]:
    return tomllib.loads(_CONFIG.read_text(encoding="utf-8"))


def plain(title: str) -> str:
    """A name without its course code, so "CE 475: Computer Networks" is the Computer Networks you already have."""
    return " ".join(re.sub(r"^[A-Za-z]{2,5}\s?\d{3}[A-Za-z]{0,2}\s*:\s*", "", title).lower().split())


def view() -> dict[str, Any]:
    everything = [c for c in service.list_courses() if c["status"] == "active"]
    level, grade, programme, today = guide.level(), guide.profile("grade"), guide.profile("programme"), date.today()
    current = guide.current()
    university = guide.profile("university")
    semester = curriculum.semester(today) if level == "University" and grade else ""
    published = curriculum.outline(university, programme, grade, int(semester[-1])) if semester else {"courses": [], "note": ""}
    offered = published["courses"] if semester else curriculum.subjects(grade, programme)
    mine = [c for c in everything if current is None or c["id"] in current]
    have = set() if current is None else {plain(c["title"]) for c in mine}
    listed = [{**s, "taking": plain(s["title"]) in have} for s in offered]
    year = guide.profile("year")
    if grade and not year:
        year = str(curriculum.school_year(today))
        guide.set_profile("year", year)
    moved = curriculum.next_grade(grade) if grade and curriculum.school_year(today) > int(year) else ""
    reopens = curriculum.holiday(level, today)
    pick = lambda c: {"id": c["id"], "title": c["title"], "credits": c["credits"]}
    return {"level": level, "grade": grade, "programme": programme, "programmes": curriculum.programmes(level, university),
            "university": university, "universities": [u["name"] for u in curriculum.universities()["university"]],
            "on_break": guide.on_break(), "grades": curriculum.grades(), "checked": curriculum.config()["checked"],
            "subjects": listed, "outline_note": published["note"], "confirmed": bool(grade) and guide.profile("confirmed") == f"{grade}|{programme}", "moved_to": moved,
            "ask_break": reopens if reopens and guide.profile("break_asked") != reopens else "",
            "semester": semester[-1:] if semester else "", "new_semester": bool(semester) and guide.profile("semester") != semester,
            "chosen": current is not None, "courses": [pick(c) for c in mine]}


def set_class(level: str, grade: str, programme: str = "", university: str = "") -> None:
    if grade and grade not in curriculum.grades().get(level, []):
        raise ValueError("Choose a class from that level")
    programme = " ".join(programme.split())[:120]
    if level == "Senior high" and programme and programme not in curriculum.programmes(level):
        raise ValueError("Choose one of the programmes")
    guide.set_level(level)
    guide.set_profile("grade", grade)
    guide.set_profile("programme", programme)
    guide.set_profile("university", " ".join(university.split())[:120])
    guide.set_profile("year", str(curriculum.school_year(date.today())))


def set_break(on: bool, until: str = "") -> None:
    if until:
        date.fromisoformat(until)
        guide.set_profile("break_asked", until)
    guide.set_profile("break", "1" if on else "")
    guide.set_profile("break_until", until if on else "")


def parse_courses(text: str) -> list[tuple[str, float]]:
    """One course a line, with credit hours at the end if known: "Computer Networks, 3"."""
    out = []
    for line in text.splitlines():
        line = line.strip(" \t-*|,;.:")
        match = re.match(r"^(.*?)[\s,;:|(-]+(\d(?:\.\d)?)\s*(?:credit\s*hours?|credits?|hrs?|ch)?\)?$", line, re.IGNORECASE)
        title, credits = (match.group(1).strip(" ,;.:(-"), float(match.group(2))) if match else (line, 0.0)
        if title:
            out.append((title[:200], credits))
    return out


def _existing(title: str) -> dict[str, Any] | None:
    """A course you already have under this name; the one with the most in it wins."""
    matches = [c for c in service.list_courses(include_hidden=True) if c["status"] != "deleted" and plain(c["title"]) == plain(title)]
    topics = service.list_topics_by_course()
    return max(matches, key=lambda c: (topics.get(c["id"], 0), c["title"].lower() == title.lower()), default=None)


def fill_empty() -> None:
    """A course with nothing inside it would never be planned, so it gets first topics to change as you like."""
    chosen = guide.current()
    if chosen is None:
        return
    school = bool(curriculum.subjects(guide.profile("grade"), guide.profile("programme")))
    counts = service.list_topics_by_course()
    for course in service.list_courses():
        if course["id"] in chosen and not counts.get(course["id"]):
            names = curriculum.starter_topics(course["title"], guide.level()) if school else ["overview", "key ideas", "past questions"]
            for name in names:
                service.create_topic(f"{course['title']}: {name}" if name != course["title"] else name, "school", course["id"])


def confirm(keep: list[dict[str, Any]], add: str) -> dict[str, int]:
    """Sets the courses you are taking. Every other one stops being a course and its topics become research.
    Nothing is deleted: pick it again and it comes back."""
    everything = service.list_courses(include_hidden=True)
    before = guide.current() or set()
    now = set()
    for kept in keep:
        if any(c["id"] == kept["id"] for c in everything):
            service.set_course_credits(kept["id"], kept["credits"])
            now.add(kept["id"])
    for title, credits in parse_courses(add):
        old = _existing(title)
        course_id = old["id"] if old else service.create_course(title, credits)["id"]
        if old and credits:
            service.set_course_credits(course_id, credits)
        now.add(course_id)
    for course in service.list_courses(include_hidden=True):
        if course["id"] in now:
            service.set_course_status(course["id"], "active")
        elif course["status"] in ("active", "done"):
            service.set_course_status(course["id"], "research")
    guide.set_profile("current", json.dumps(sorted(now)))
    guide.set_profile("confirmed", f"{guide.profile('grade')}|{guide.profile('programme')}")
    if guide.level() == "University":
        guide.set_profile("semester", curriculum.semester(date.today()))
    fill_empty()
    from . import sorting

    sorting.sort_topics()
    return {"added": len(now - before), "removed": len(before - now)}
