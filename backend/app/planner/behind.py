"""What is being left behind: sessions missed, courses gone quiet, and the next topic not yet touched."""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from ..db import connect
from . import service, timetable


def behind(day: date, since: str | None = None) -> dict[str, Any]:
    cfg = timetable.settings()
    term_start = since or ""
    since = max((day - timedelta(days=cfg["behind_days"])).isoformat(), term_start)
    topics, attempts, _ = service._fetch_inputs()
    course_of = {t["id"]: t["course_id"] for t in topics if t["course_id"] is not None}
    with connect() as conn:
        rows = conn.execute("SELECT topic_id, status, date FROM activity WHERE topic_id IS NOT NULL AND date<? AND date>=?", (day.isoformat(), term_start)).fetchall()
        titles = {r["id"]: r["title"] for r in conn.execute("SELECT id, title FROM course")}
        opened = {r["date"] for r in conn.execute("SELECT date FROM plan_day")}
        done_today = {r["topic_id"] for r in conn.execute("SELECT topic_id FROM activity WHERE status='done'")}

    missed: dict[int, int] = {}
    last: dict[int, str] = {}
    for r in rows:
        course = course_of.get(r["topic_id"])
        if course is None:
            continue
        if r["status"] == "done":
            last[course] = max(last.get(course, ""), r["date"])
        elif r["date"] >= since:
            missed[course] = missed.get(course, 0) + 1
    touched = done_today | {a["topic_id"] for a in attempts}

    out = []
    for course in set(missed) | set(last):
        idle = (day - date.fromisoformat(last[course])).days if course in last else None
        if not missed.get(course) and (idle is None or idle < cfg["nudge_days"]):
            continue
        waiting = sorted(t["id"] for t in topics if t["course_id"] == course and t["id"] not in touched)
        name = next((t["title"] for t in topics if waiting and t["id"] == waiting[0]), "")
        out.append({"course_id": course, "course": titles.get(course, ""), "missed": missed.get(course, 0), "idle": idle,
                    "untouched": len(waiting), "next_id": waiting[0] if waiting else None, "next": name})
    out.sort(key=lambda c: (-c["missed"], -(c["idle"] or 0), c["course"]))

    # free days since you started on which Alverri was never opened
    free = {s["weekday"] for s in timetable.slots()}
    unopened = 0
    if opened:
        d = max(date.fromisoformat(min(opened)), day - timedelta(days=cfg["behind_days"]))
        while d < day:
            unopened += d.weekday() in free and d.isoformat() not in opened
            d += timedelta(days=1)
    return {"courses": out, "unopened": unopened, "days": cfg["behind_days"]}
