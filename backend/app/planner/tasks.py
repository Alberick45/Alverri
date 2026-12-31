"""Assignments and projects: kept here, and shared out over the free days before they are due."""
from __future__ import annotations

import math
from datetime import date, timedelta
from typing import Any

from ..db import connect
from . import timetable


def open_tasks() -> list[dict[str, Any]]:
    with connect() as conn:
        return [dict(r) for r in conn.execute("SELECT id, title, kind, due, minutes, spent, course_id, topic_id FROM study_task WHERE finished=0 ORDER BY due, id")]


def add(title: str, kind: str, due: str, minutes: int, course_id: int | None, topic_id: int | None) -> None:
    title = title.strip()
    if not title:
        raise ValueError("Give it a name")
    date.fromisoformat(due)
    with connect() as conn:
        if topic_id is not None:
            row = conn.execute("SELECT course_id FROM topic WHERE id=?", (topic_id,)).fetchone()
            if not row:
                raise ValueError("Topic not found")
            course_id = course_id or row["course_id"]
        conn.execute("INSERT INTO study_task (title, kind, due, minutes, course_id, topic_id) VALUES (?,?,?,?,?,?)", (title, kind, due, minutes, course_id, topic_id))
        conn.commit()


def finish(task_id: int) -> None:
    """Finished or dropped: it stops being planned, including anything not yet started."""
    with connect() as conn:
        conn.execute("UPDATE study_task SET finished=1 WHERE id=?", (task_id,))
        conn.execute("DELETE FROM activity WHERE task_id=? AND status='planned'", (task_id,))
        conn.commit()


def record(activity_id: int) -> None:
    """Time you finished counts towards the task."""
    with connect() as conn:
        conn.execute("UPDATE study_task SET spent=spent+(SELECT minutes FROM activity WHERE id=?) WHERE id=(SELECT task_id FROM activity WHERE id=?)", (activity_id, activity_id))
        conn.commit()


def share(day: date, minutes: int, block: int, skip: set[int] = frozenset()) -> list[dict[str, Any]]:
    """Today's slice of each open task, soonest deadline first."""
    if minutes <= 0:
        return []
    todo = [t for t in open_tasks() if t["id"] not in skip]
    if not todo:
        return []
    free_weekdays = {s["weekday"] for s in timetable.slots()}
    urgent = any((date.fromisoformat(t["due"]) - day).days <= 1 for t in todo)
    room = minutes if urgent else max(block, int(minutes * timetable.settings()["task_share"]))
    out = []
    for t in todo:
        left_days = (date.fromisoformat(t["due"]) - day).days
        work_days = max(1, sum((day + timedelta(n)).weekday() in free_weekdays for n in range(max(left_days, 0))))
        remaining = max(t["minutes"] - t["spent"], block)
        today = min(math.ceil(remaining / work_days / 5) * 5, remaining, room)
        today = max(today, min(block, room))
        if today <= 0:
            break
        when = "overdue" if left_days < 0 else "due today" if left_days == 0 else f"due in {left_days} day{'s' if left_days != 1 else ''}"
        out.append({"task_id": t["id"], "topic_id": t["topic_id"], "title": t["title"], "minutes": today,
                    "reason": f"{t['kind'].capitalize()}, {when}. About {remaining} min of work left."})
        room -= today
    return out
