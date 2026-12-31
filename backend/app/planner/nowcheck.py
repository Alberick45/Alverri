"""Is something due right now, is the free time running out, or has it gone?"""
from __future__ import annotations

from datetime import datetime
from typing import Any

from ..db import connect
from . import school, service, timetable


def check(now: datetime) -> dict[str, Any]:
    day = now.date()
    if not timetable.active() or not timetable.offered(day):
        return {"state": None}
    waiting = [a for a in service.list_activities(day.isoformat()) if a["status"] != "done"]
    parts = [p for s in timetable.slots() if s["weekday"] == day.weekday() for p in school.free_parts(s, day)]
    if not waiting or not parts:
        return {"state": None}
    clock = now.hour * 60 + now.minute
    left = sum(max(0, e - max(a, clock)) for a, e in parts)
    planned = sum(a["minutes"] for a in waiting)
    first = {"id": waiting[0]["id"], "title": waiting[0]["topic_title"] or waiting[0]["reason"], "minutes": waiting[0]["minutes"]}
    state = "passed" if left == 0 else None
    if left and any(a <= clock < e for a, e in parts):
        state = "short" if left < planned else "due"
    return {"state": state, "item": first, "left": left, "planned": planned, "count": len(waiting)}


def not_today(reason: str, now: datetime) -> None:
    with connect() as conn:
        conn.execute("INSERT INTO not_today (date, reason) VALUES (?,?)", (now.date().isoformat(), reason.strip()[:300]))
        conn.commit()
    service.replan(now.date(), 0)
