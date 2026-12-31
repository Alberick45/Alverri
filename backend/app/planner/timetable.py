"""Your free times and test dates, which subjects a day gets, and when a suggestion counts as accepted."""
from __future__ import annotations

import tomllib
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

from ..db import connect
from . import school
from ..tree import guide

_CONFIG = Path(__file__).resolve().parents[3] / "config" / "learner.toml"
_LIMITS = {"subjects_per_day": (1, 8), "research_per_day": (0, 8), "topics_per_course": (1, 12)}


def _now() -> datetime:
    return datetime.now()


def settings() -> dict[str, Any]:
    out = dict(tomllib.loads(_CONFIG.read_text(encoding="utf-8"))["timetable"])
    with connect() as conn:
        for row in conn.execute("SELECT key, value FROM planner_setting"):
            out[row["key"]] = row["value"] if row["key"] == "accept_by" else int(row["value"])
    return out


def slots() -> list[dict[str, Any]]:
    with connect() as conn:
        return [dict(r) for r in conn.execute("SELECT weekday, start, minutes, course_id, topic_id FROM timetable_slot ORDER BY weekday, start")]


def tests(since: date) -> list[dict[str, Any]]:
    with connect() as conn:
        return [dict(r) for r in conn.execute("SELECT id, course_id, date FROM course_test WHERE date>=? ORDER BY date", (since.isoformat(),))]


def save(new_slots: list[dict[str, Any]], new_settings: dict[str, Any]) -> None:
    datetime.strptime(new_settings["accept_by"], "%H:%M")
    for key, (low, high) in _LIMITS.items():
        if not low <= int(new_settings[key]) <= high:
            raise ValueError(f"{key.replace('_', ' ')} must be between {low} and {high}")
    ends: dict[int, int] = {}
    for s in sorted(new_slots, key=lambda x: (x["weekday"], x["start"])):
        datetime.strptime(s["start"], "%H:%M")
        start = school.minutes_of(s["start"])
        if start < ends.get(s["weekday"], 0):
            raise ValueError("Two free times on the same day overlap. Join them or move one.")
        ends[s["weekday"]] = start + s["minutes"]
    with connect() as conn:
        conn.execute("DELETE FROM timetable_slot")
        conn.executemany("INSERT INTO timetable_slot (weekday, start, minutes, course_id, topic_id) VALUES (?,?,?,?,?)",
                         [(s["weekday"], s["start"], s["minutes"], s.get("course_id"), s.get("topic_id")) for s in new_slots])
        for key in (*_LIMITS, "accept_by"):
            conn.execute("INSERT INTO planner_setting (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (key, str(new_settings[key])))
        conn.commit()


def add_test(course_id: int, day: str) -> None:
    date.fromisoformat(day)
    with connect() as conn:
        if not conn.execute("SELECT 1 FROM course WHERE id=?", (course_id,)).fetchone():
            raise ValueError("Course not found")
        conn.execute("INSERT INTO course_test (course_id, date) VALUES (?,?)", (course_id, day))
        conn.commit()


def remove_test(test_id: int) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM course_test WHERE id=?", (test_id,))


def active() -> bool:
    return bool(slots())


def today_slots(day: date) -> list[dict[str, Any]]:
    """The day's free times, less any class that falls inside them."""
    out = []
    for s in slots():
        if s["weekday"] == day.weekday():
            left = sum(e - a for a, e in school.free_parts(s, day))
            if left >= 10:
                out.append({**s, "minutes": left})
    return out


def tests_soon(day: date) -> dict[int, int]:
    """Courses with a test coming up: course id to days left."""
    window = settings()["test_window_days"]
    out: dict[int, int] = {}
    for t in tests(day):
        left = (date.fromisoformat(t["date"]) - day).days
        if left <= window:
            out.setdefault(t["course_id"], left)
    return out


def _last_planned(day: date) -> dict[int, str]:
    with connect() as conn:
        return {r["topic_id"]: r["last"] for r in conn.execute("SELECT topic_id, MAX(date) AS last FROM activity WHERE date<? AND topic_id IS NOT NULL GROUP BY topic_id", (day.isoformat(),))}


def choose(states: list[Any], day: date, minutes: int, block: int, longest: int, avoid: set[int] = frozenset()) -> list[tuple[Any, int, str]]:
    """Pick today's topics: a few subjects, some courses and some research. Returns (topic, minutes, why)."""
    if minutes <= 0 or not states:
        return []
    cfg = settings()
    blocks = max(1, minutes // block)
    soon = tests_soon(day)
    today = today_slots(day)
    wanted_courses = {s["course_id"] for s in today if s["course_id"]}
    wanted_topics = {s["topic_id"] for s in today if s["topic_id"]}
    last = _last_planned(day)
    current = guide.current()
    if current is not None:  # only this term's courses, unless one has a test or a slot of its own
        states = [s for s in states if s.course_id is None or s.course_id in current or s.course_id in soon or s.course_id in wanted_courses]
    resting = guide.on_break()
    light = resting and all(s.course_id is not None and s.course_id not in soon for s in states)  # only school work to offer

    def need(s: Any) -> tuple:
        return (s.id in avoid, s.id not in wanted_topics, not s.weak, not s.due, last.get(s.id, ""), s.id)

    courses: dict[int, list[Any]] = {}
    research = []
    for s in states:
        if s.course_id is None:
            research.append(s)
        else:
            courses.setdefault(s.course_id, []).append(s)
    for group in courses.values():
        group.sort(key=need)
    research.sort(key=need)

    def rank(cid: int) -> tuple:
        group = courses[cid]
        return (cid not in soon, soon.get(cid, 0), cid not in wanted_courses, all(s.id in avoid for s in group),
                max((last.get(s.id, "") for s in group), default=""), -sum(s.weak or s.due for s in group), -group[0].credits, cid)

    ordered = sorted(courses, key=rank)
    total = 1 if light else min(cfg["subjects_per_day"], blocks)
    if light:
        blocks = 1
    n_research = min(cfg["research_per_day"], total, len(research))
    if total > 1 and ordered:  # keep room for a course and for research
        n_research = min(n_research, total - 1)
    if resting and research and total > 1:  # one light course item, the rest research
        n_research = min(total - 1, len(research))
    chosen = ordered[: total - n_research]
    n_research = min(total - len(chosen), len(research)) if len(chosen) < total - n_research else n_research

    picks: list[Any] = [courses[c][0] for c in chosen] + research[:n_research]
    # spare time goes to more topics from the chosen courses, a test course first and without the limit
    used = {c: 1 for c in chosen}
    spare = 0 if resting else blocks - len(picks)
    for cid in [c for c in chosen if c in soon]:
        while spare > 0 and used[cid] < min(len(courses[cid]), cfg["test_topics_per_day"]):
            picks.append(courses[cid][used[cid]])
            used[cid] += 1
            spare -= 1
    added = True
    while spare > 0 and added:
        added = False
        for cid in sorted(chosen, key=lambda c: -sum(s.weak for s in courses[c])):
            if spare > 0 and used[cid] < min(len(courses[cid]), cfg["topics_per_course"]):
                picks.append(courses[cid][used[cid]])
                used[cid] += 1
                spare -= 1
                added = True
    if not picks:
        return []

    # not too much that is new in one day
    kept, fresh = [], 0
    for s in picks:
        if getattr(s, "is_new", False) and s.course_id not in soon:
            if fresh >= cfg["new_topics_per_day"]:
                continue
            fresh += 1
        kept.append(s)
    picks = kept
    if not picks:
        return []

    each = min(longest, max(1, minutes // len(picks)))
    out = []
    for s in picks:
        why = ""
        if s.course_id in soon:
            days = soon[s.course_id]
            why = "Test today." if days == 0 else f"Test in {days} day{'s' if days != 1 else ''}."
        elif s.id in wanted_topics or s.course_id in wanted_courses:
            why = "On your timetable today."
        out.append((s, each, why))
    return out


def check_pick(day: str, topic_id: int) -> None:
    """Your own picks follow the same per-course limit, unless there is a test."""
    if not active():
        return
    with connect() as conn:
        row = conn.execute("SELECT c.id, c.title FROM topic t JOIN course c ON c.id=t.course_id WHERE t.id=?", (topic_id,)).fetchone()
        if not row or row["id"] in tests_soon(date.fromisoformat(day)):
            return
        have = conn.execute("SELECT COUNT(*) AS n FROM activity a JOIN topic t ON t.id=a.topic_id WHERE a.date=? AND t.course_id=?", (day, row["id"])).fetchone()["n"]
    limit = settings()["topics_per_course"]
    if have >= limit:
        raise ValueError(f"You already have {have} topics from {row['title']} that day (your limit is {limit}). Add a test date on My plan to go past it.")


def shown(day: date) -> set[int]:
    with connect() as conn:
        return {r["topic_id"] for r in conn.execute("SELECT topic_id FROM plan_shown WHERE date=?", (day.isoformat(),))}


def remember(day: date, topic_ids: set[int]) -> None:
    with connect() as conn:
        conn.executemany("INSERT OR IGNORE INTO plan_shown (date, topic_id) VALUES (?,?)", [(day.isoformat(), i) for i in topic_ids if i])
        conn.commit()


def forget(day: date) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM plan_day WHERE date=?", (day.isoformat(),))
        conn.commit()


def managed() -> bool:
    """Once there is a timetable or a chosen list of courses, days are suggested and accepted."""
    return active() or guide.current() is not None


def offer(day: date) -> None:
    with connect() as conn:
        conn.execute("INSERT OR IGNORE INTO plan_day (date, offered_at) VALUES (?,?)", (day.isoformat(), _now().isoformat(timespec="seconds")))
        conn.commit()


def offered(day: date) -> bool:
    with connect() as conn:
        return bool(conn.execute("SELECT 1 FROM plan_day WHERE date=?", (day.isoformat(),)).fetchone())


def accept(day: date) -> None:
    offer(day)
    with connect() as conn:
        conn.execute("UPDATE plan_day SET accepted=1 WHERE date=?", (day.isoformat(),))
        conn.commit()


def status(day: date) -> dict[str, Any]:
    """Accepted when you said so, or once the cut-off has passed."""
    cfg = settings()
    now = _now()
    with connect() as conn:
        row = conn.execute("SELECT offered_at, accepted FROM plan_day WHERE date=?", (day.isoformat(),)).fetchone()
    accept_at = datetime.combine(day, datetime.strptime(cfg["accept_by"], "%H:%M").time())
    if row:
        accept_at = max(accept_at, datetime.fromisoformat(row["offered_at"]) + timedelta(minutes=cfg["grace_minutes"]))
    accepted = bool(row and row["accepted"]) or day < now.date() or bool(row and now >= accept_at)
    if accepted and row and not row["accepted"]:
        accept(day)
    return {"accepted": accepted, "accept_at": accept_at.strftime("%H:%M")}
