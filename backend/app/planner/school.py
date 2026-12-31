"""Your class timetable and term dates. Class time is not free time."""
from __future__ import annotations

import re
from datetime import date
from typing import Any

from ..db import connect
from ..tree import service as tree
from ..tree.similar import course_alike

_DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
_TIME = r"(\d{1,2})(?:[:.h](\d{2}))?\s*([ap]\.?m\.?)?"


def _clock(hour: str, minute: str | None, half: str | None) -> str:
    h, m = int(hour), int(minute or 0)
    if half:
        h = h % 12 + (12 if half.lower().startswith("p") else 0)
    if h > 23 or m > 59:
        raise ValueError
    return f"{h:02d}:{m:02d}"


def parse(text: str) -> list[dict[str, Any]]:
    """Lines such as "Monday 8:00-10:00 Computer Networks", or a day on its own line with times under it."""
    courses = [c for c in tree.list_courses() if c["status"] == "active"]
    found, day = [], None
    for line in text.splitlines():
        line = line.strip(" \t|-*")
        head = re.match(r"(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b[\s:,|]*", line, re.IGNORECASE)
        if head:
            day, line = _DAYS.index(head.group(1).lower()), line[head.end():]
        times = re.search(_TIME + r"\s*(?:-|–|—|to)\s*" + _TIME, line, re.IGNORECASE)
        if day is None or not times:
            continue
        try:
            start = _clock(*times.group(1, 2, 3))
            finish = _clock(*times.group(4, 5, 6))
        except ValueError:
            continue
        if finish <= start:  # "11 - 1" means one in the afternoon
            finish = f"{int(finish[:2]) + 12:02d}{finish[2:]}"
        title = " ".join((line[: times.start()] + " " + line[times.end():]).split()).strip(" |-,:")
        if not title or finish <= start or finish > "23:59":
            continue
        match = next((c["id"] for c in courses if course_alike(c["title"], title)), None)
        found.append({"weekday": day, "start": start, "finish": finish, "title": title[:120], "course_id": match})
    return found


def classes() -> list[dict[str, Any]]:
    with connect() as conn:
        return [dict(r) for r in conn.execute("SELECT weekday, start, finish, title, course_id FROM class_slot ORDER BY weekday, start")]


def save_classes(rows: list[dict[str, Any]]) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM class_slot")
        conn.executemany("INSERT INTO class_slot (weekday, start, finish, title, course_id) VALUES (:weekday,:start,:finish,:title,:course_id)", rows)
        conn.commit()


def term() -> dict[str, str] | None:
    with connect() as conn:
        row = conn.execute("SELECT name, start, finish FROM school_term WHERE id=1").fetchone()
    return dict(row) if row else None


def save_term(name: str, start: str, finish: str) -> None:
    if date.fromisoformat(finish) <= date.fromisoformat(start):
        raise ValueError("The term must end after it starts")
    with connect() as conn:
        conn.execute("INSERT OR REPLACE INTO school_term (id, name, start, finish) VALUES (1,?,?,?)", (name.strip() or "This term", start, finish))
        conn.commit()


def minutes_of(clock: str) -> int:
    return int(clock[:2]) * 60 + int(clock[3:])


def free_parts(slot: dict[str, Any], day: date) -> list[tuple[int, int]]:
    """A free time with the classes of that day cut out of it, as minutes since midnight."""
    now_term = term()
    teaching = not now_term or now_term["start"] <= day.isoformat() <= now_term["finish"]
    parts = [(minutes_of(slot["start"]), min(1440, minutes_of(slot["start"]) + slot["minutes"]))]
    for c in classes() if teaching else []:
        if c["weekday"] != day.weekday():
            continue
        a, b = minutes_of(c["start"]), minutes_of(c["finish"])
        parts = [piece for s, e in parts for piece in ((s, min(e, a)), (max(s, b), e)) if piece[1] > piece[0]]
    return parts
