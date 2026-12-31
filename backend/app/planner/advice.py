"""Turns what was missed into what to do about it, judged against your own week."""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from ..db import connect
from ..quiz import service as quiz_service
from ..tree import guide
from . import behind, school, service, timetable


def _quiet() -> dict[int, dict[str, Any]]:
    with connect() as conn:
        return {r["course_id"]: dict(r) for r in conn.execute("SELECT course_id, until, times FROM course_quiet")}


def im_fine(course_id: int, day: date) -> None:
    """Quiet this course for a while, and expect to be told later next time."""
    until = (day + timedelta(days=timetable.settings()["nudge_days"])).isoformat()
    with connect() as conn:
        conn.execute("INSERT INTO course_quiet (course_id, until, times) VALUES (?,?,1) ON CONFLICT(course_id) DO UPDATE SET until=excluded.until, times=times+1", (course_id, until))
        conn.commit()


def per_week(courses: int) -> float:
    """How often one course can realistically come round with your free days and subject limit."""
    cfg = timetable.settings()
    days = len({s["weekday"] for s in timetable.slots()})
    return max(0.25, days * max(1, cfg["subjects_per_day"] - cfg["research_per_day"]) / max(1, courses))


def courses(day: date) -> dict[str, Any]:
    cfg = timetable.settings()
    term = school.term()
    seen = behind.behind(day, since=term["start"] if term else None)
    topics, _, credits = service._fetch_inputs()
    active = {t["course_id"] for t in topics if t["course_id"] is not None}
    usual = per_week(len(active))
    progress = quiz_service.progress_map()
    by_course = {c["course_id"]: c for c in seen["courses"]}
    tests: dict[int, int] = {}
    for t in timetable.tests(day):
        tests.setdefault(t["course_id"], (date.fromisoformat(t["date"]) - day).days)
    with connect() as conn:
        names = {r["id"]: r["title"] for r in conn.execute("SELECT id, title FROM course")}

    out, quiet = [], _quiet()
    for cid in set(by_course) | {c for c, left in tests.items() if left <= cfg["test_window_days"]}:
        item = by_course.get(cid, {"missed": 0, "idle": None, "next_id": None, "next": ""})
        scores = [progress[t["id"]]["mastery"] for t in topics if t["course_id"] == cid and t["id"] in progress and progress[t["id"]]["mastery"] is not None]
        mastery = round(sum(scores) / len(scores)) if scores else None
        weak = mastery is not None and mastery < 50
        left = tests.get(cid)
        missed, idle, times = item["missed"], item["idle"], quiet.get(cid, {}).get("times", 0)
        current = guide.current()
        if current is not None and cid not in current and left is None:
            continue
        if guide.on_break() and left is None:
            continue
        allowed = max(1, round(usual)) + min(times, 3)          # missed sessions that are still ordinary for you
        gap = round(7 / usual) * 2 + times * cfg["nudge_days"]  # days without it that are still ordinary
        sessions = f"missed {missed} session{'s' if missed != 1 else ''}"
        name, then = names.get(cid, "This course"), f" Do {item['next']} next." if item["next"] else ""
        if left is not None and left <= cfg["urgent_days"]:
            when = "today" if left == 0 else "tomorrow" if left == 1 else f"in {left} days"
            level, message = 0, f"Your {name} test is {when}" + (f" and you have {sessions}" if missed else "") + ". Put it first now and check you are ready."
        elif left is not None and left <= cfg["test_window_days"]:
            level, message = 1, f"{name} test in {left} days" + (f", with {sessions.replace('missed', 'you having missed')}" if missed else "") + f". Test yourself early to find the gaps.{then}"
        elif quiet.get(cid, {}).get("until", "") > day.isoformat():
            continue
        elif weak and missed:
            level, message = 1, f"{name} is a weak spot for you ({mastery}% in quizzes) and you have {sessions}.{then}"
        elif missed > allowed or (idle is not None and idle > gap):
            what = f"You have {sessions} of {name}" if missed else f"You have not touched {name} for {idle} days"
            level, message = 2, f"{what}, more than is usual for your week.{then}"
        else:
            continue
        out.append({"course_id": cid, "level": level, "message": message, "next_id": item["next_id"], "test": left is not None or weak,
                    "can_quiet": left is None, "credits": credits.get(cid, 0), "missed": missed})
    out.sort(key=lambda c: (c["level"], -c["credits"], -c["missed"]))
    return {"courses": out[:4], "unopened": 0 if guide.on_break() else seen["unopened"], "days": seen["days"],
            "on_break": guide.on_break(), "ask_class": not guide.profile("grade") and guide.level() != "Learning on my own"}
