"""What needs attention but is not in today's plan."""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from ..db import connect
from . import interests, service, tasks, timetable


def waiting(day: date) -> list[dict[str, Any]]:
    today = service.list_activities(day.isoformat())
    topics_today = {a["topic_id"] for a in today if a["topic_id"]}
    tasks_today = {a["task_id"] for a in today if a["task_id"]}
    since = (day - timedelta(days=timetable.settings()["behind_days"])).isoformat()
    out: list[dict[str, Any]] = []
    for t in tasks.open_tasks():
        if t["id"] not in tasks_today:
            out.append({"key": f"task{t['id']}", "title": t["title"], "why": f"{t['kind'].capitalize()}, due {t['due']}", "task_id": t["id"], "topic_id": t["topic_id"]})
    with connect() as conn:
        missed = conn.execute(
            """SELECT a.topic_id, t.title, MAX(a.date) AS last FROM activity a JOIN topic t ON t.id=a.topic_id
               WHERE a.status<>'done' AND a.task_id IS NULL AND a.date<? AND a.date>=? AND t.status NOT IN ('archived','deleted')
                 AND a.topic_id NOT IN (SELECT topic_id FROM activity WHERE status='done' AND topic_id IS NOT NULL)
               GROUP BY a.topic_id ORDER BY last DESC LIMIT 12""", (day.isoformat(), since)).fetchall()
    out += [{"key": f"topic{r['topic_id']}", "title": r["title"], "why": f"Planned on {r['last']}, not done", "topic_id": r["topic_id"], "task_id": None}
            for r in missed if r["topic_id"] not in topics_today]
    out += [{"key": f"interest{i['id']}", "title": i["name"], "why": "An interest waiting its turn", "topic_id": None, "task_id": None}
            for i in interests.view()["waiting"] if i["task_id"] not in tasks_today]
    return out


def add(day: date, topic_id: int | None, task_id: int | None, title: str, minutes: int) -> None:
    """Your own choice to take something on today."""
    if task_id is None and topic_id is None:
        service.add_custom_activity(day.isoformat(), minutes, title, "do", None)
        return
    made = service.add_custom_activity(day.isoformat(), minutes, "You took this from your waiting list.", "do" if task_id else "learn", topic_id)
    if task_id:
        with connect() as conn:
            conn.execute("UPDATE activity SET task_id=? WHERE id=?", (task_id, made["id"]))
            conn.commit()
