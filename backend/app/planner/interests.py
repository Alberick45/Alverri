"""Everything you would like to learn. One is worked on at a time, ending in something that works."""
from __future__ import annotations

import tomllib
from datetime import date, timedelta
from typing import Any

from ..db import connect
from ..tree import guide
from ..tree import service as tree
from . import tasks, timetable


def add(name: str) -> None:
    name = " ".join(name.split())
    if not name:
        raise ValueError("Say what you are interested in")
    with connect() as conn:
        if conn.execute("SELECT 1 FROM interest WHERE lower(name)=lower(?)", (name,)).fetchone():
            raise ValueError("That is already on your list")
        conn.execute("INSERT INTO interest (name) VALUES (?)", (name,))
        conn.commit()


def remove(interest_id: int) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM interest WHERE id=?", (interest_id,))
        conn.commit()


def view() -> dict[str, Any]:
    with connect() as conn:
        rows = [dict(r) for r in conn.execute(
            "SELECT i.id, i.name, i.done, i.task_id, COALESCE(t.finished, 1) AS closed FROM interest i LEFT JOIN study_task t ON t.id=i.task_id ORDER BY i.id")]
    open_extra = next((t for t in tasks.open_tasks() if t["kind"] == "extra"), None)
    waiting = [r for r in rows if not r["done"] and (r["task_id"] is None or r["closed"])]
    return {"waiting": waiting, "active": open_extra["title"] if open_extra else None,
            "finished": [r["name"] for r in rows if r["done"]], "suggestion": None if open_extra else _suggest(waiting)}


def _suggest(waiting: list[dict[str, Any]]) -> dict[str, Any] | None:
    """One that helps a course you are taking; otherwise the one that has waited longest untried."""
    if not waiting:
        return None
    courses = [c for c in tree.list_courses() if c["status"] == "active"]
    for row in waiting:
        for course in courses:
            shared = {w for w in row["name"].lower().split() if len(w) > 3} & set(course["title"].lower().split())
            if shared:
                return {"id": row["id"], "name": row["name"], "why": f"it also helps with {course['title']}"}
    first = next((r for r in waiting if r["task_id"] is None), waiting[0])
    return {"id": first["id"], "name": first["name"], "why": "it has waited the longest"}


def start(interest_id: int, today: date) -> None:
    with connect() as conn:
        row = conn.execute("SELECT name FROM interest WHERE id=? AND done=0", (interest_id,)).fetchone()
    if not row:
        raise ValueError("That is not on your list")
    due = (today + timedelta(days=timetable.settings()["extra_days"])).isoformat()
    tasks.add(row["name"], "extra", due, None, None, None)
    with connect() as conn:
        conn.execute("UPDATE interest SET task_id=(SELECT MAX(id) FROM study_task WHERE kind='extra') WHERE id=?", (interest_id,))
        conn.commit()


def stop(finished: bool) -> None:
    """Finished: it joins your portfolio. Parked: it goes back on the list with its time kept."""
    extra = next((t for t in tasks.open_tasks() if t["kind"] == "extra"), None)
    if not extra:
        raise ValueError("Nothing is in progress")
    tasks.finish(extra["id"])
    if finished:
        with connect() as conn:
            conn.execute("UPDATE interest SET done=1 WHERE task_id=?", (extra["id"],))
            conn.commit()


def portfolio_prompt() -> str:
    done = view()["finished"]
    if not done:
        raise ValueError("Finish a project first")
    cfg = tomllib.loads(timetable._CONFIG.read_text(encoding="utf-8"))["portfolio"]
    return cfg["prompt"].format(done=", ".join(done), level=guide.level())
