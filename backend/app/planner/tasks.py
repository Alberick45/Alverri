"""Assignments and projects: kept here, and shared out over the free days before they are due."""
from __future__ import annotations

import math
import statistics
import tomllib
from datetime import date, timedelta
from typing import Any

from ..db import connect
from . import timetable


def open_tasks() -> list[dict[str, Any]]:
    with connect() as conn:
        return [dict(r) for r in conn.execute("SELECT id, title, kind, due, minutes, spent, course_id, topic_id FROM study_task WHERE finished=0 ORDER BY due, id")]


def pace() -> float:
    """How your real time compares with the guess, over work you finished. 1 until there is something to learn from."""
    with connect() as conn:
        ratios = [r["spent"] / r["minutes"] for r in conn.execute("SELECT spent, minutes FROM study_task WHERE finished=1 AND spent>0 ORDER BY id DESC LIMIT 10")]
    return min(3.0, max(0.5, statistics.median(ratios))) if ratios else 1.0


def estimate(size: str) -> int:
    sizes = tomllib.loads(timetable._CONFIG.read_text(encoding="utf-8"))["task_sizes"]
    return int(round(sizes[size] * pace() / 5) * 5)


def _checked(title: str, kind: str, due: str, task_id: int = 0) -> str:
    title = title.strip()
    if not title:
        raise ValueError("Give it a name")
    date.fromisoformat(due)
    if kind == "extra" and any(t["kind"] == "extra" and t["id"] != task_id for t in open_tasks()):
        raise ValueError("One extra at a time. Finish or drop the current one first.")
    return title


def change(task_id: int, title: str, due: str, size: str | None) -> None:
    """Goals move. Time already spent is kept."""
    kind = next((t["kind"] for t in open_tasks() if t["id"] == task_id), None)
    if not kind:
        raise ValueError("That is already finished")
    title = _checked(title, kind, due, task_id)
    with connect() as conn:
        conn.execute("UPDATE study_task SET title=?, due=? WHERE id=?", (title, due, task_id))
        if size:
            conn.execute("UPDATE study_task SET minutes=? WHERE id=?", (estimate(size), task_id))
        conn.execute("DELETE FROM activity WHERE task_id=? AND status='planned' AND date=?", (task_id, date.today().isoformat()))
        conn.commit()


def goals(day: date) -> list[dict[str, Any]]:
    """Your goals and this month's extra, with how long since you last worked on each."""
    with connect() as conn:
        last = {r["task_id"]: r["d"] for r in conn.execute("SELECT task_id, MAX(date) AS d FROM activity WHERE status='done' AND task_id IS NOT NULL GROUP BY task_id")}
    nudge = timetable.settings()["nudge_days"]
    out = []
    for t in open_tasks():
        if t["kind"] not in ("goal", "extra"):
            continue
        idle = (day - date.fromisoformat(last[t["id"]])).days if t["id"] in last else None
        out.append({"id": t["id"], "title": t["title"], "kind": t["kind"], "days_left": (date.fromisoformat(t["due"]) - day).days,
                    "percent": min(100, round(100 * t["spent"] / t["minutes"])), "idle": idle,
                    "neglected": idle is None or idle >= nudge})
    return out


def reminder_line(day: date) -> str:
    """One goal to name in a notification: the most neglected, then the nearest."""
    mine = sorted(goals(day), key=lambda g: (not g["neglected"], g["days_left"]))
    return f" Goal: {mine[0]['title']}." if mine else ""


def add(title: str, kind: str, due: str, minutes: int | None, course_id: int | None, topic_id: int | None, size: str = "medium") -> None:
    title = _checked(title, kind, due)
    minutes = minutes or estimate(size)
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
    free_weekdays = {s["weekday"] for s in timetable.slots()} or set(range(7))  # no timetable: any day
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
