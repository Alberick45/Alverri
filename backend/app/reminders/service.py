from __future__ import annotations

import logging
import re
from datetime import datetime
from typing import Any

from .. import profiles
from ..db import connect
from ..planner import service as planner_service
from ..planner import tasks as planner_tasks
from . import windows
from .config import load

DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


def _row(row) -> dict[str, Any]:
    return {"id": row["id"], "time": row["time"], "days": row["days"].split(","), "enabled": bool(row["enabled"])}


def list_reminders() -> list[dict[str, Any]]:
    with connect() as conn:
        return [_row(r) for r in conn.execute("SELECT id, time, days, enabled FROM reminder ORDER BY time, id")]


def get(reminder_id: int) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute("SELECT id, time, days, enabled FROM reminder WHERE id=?", (reminder_id,)).fetchone()
    return _row(row) if row else None


def save(time: str, days: list[str], enabled: bool = True, reminder_id: int | None = None) -> dict[str, Any]:
    """Add or change a reminder and tell Windows. Nothing is kept if Windows refuses."""
    if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", time):
        raise ValueError("Give the time as HH:MM, for example 07:30")
    chosen = [d for d in DAYS if d in days]
    if not chosen:
        raise ValueError("Pick at least one day")
    before = get(reminder_id) if reminder_id else None
    if reminder_id and not before:
        raise LookupError("Reminder not found")
    with connect() as conn:
        values = (time, ",".join(chosen), int(enabled))
        if reminder_id:
            conn.execute("UPDATE reminder SET time=?, days=?, enabled=? WHERE id=?", (*values, reminder_id))
        else:
            reminder_id = int(conn.execute("INSERT INTO reminder (time, days, enabled) VALUES (?, ?, ?)", values).lastrowid)
        if windows.supported():
            # inside the transaction: an error here rolls the database change back
            if enabled:
                windows.schedule(reminder_id, time, chosen)
            elif before:
                windows.unschedule(reminder_id)
    return {"id": reminder_id, "time": time, "days": chosen, "enabled": enabled}


def delete(reminder_id: int) -> None:
    if windows.supported():
        windows.unschedule(reminder_id)
    with connect() as conn:
        conn.execute("DELETE FROM reminder WHERE id=?", (reminder_id,))


def resync_in_background() -> None:
    """Re-register on start, so reminders survive moving the folder or restoring a backup."""
    wanted = [r for r in list_reminders() if r["enabled"]]
    if not wanted or not windows.supported():
        return

    def work() -> None:
        for r in wanted:
            try:
                windows.schedule(r["id"], r["time"], r["days"])
            except Exception:
                logging.getLogger(__name__).warning("Could not set reminder %s", r["id"], exc_info=True)

    profiles.thread(work, "alverri-reminders").start()


def message(now: datetime) -> tuple[str, str]:
    cfg = load()
    part = "morning" if now.hour < cfg["noon_hour"] else "afternoon" if now.hour < cfg["evening_hour"] else "evening"
    items = planner_service.preview_today_plan(now.date())
    waiting = [i for i in items if i["status"] != "done"]
    if waiting:
        first = waiting[0]
        name = first["topic_title"] or first["reason"]
        body = f"Next: {name} ({first['minutes']} min). {len(waiting)} to do today."
    elif items:
        body = "Today's plan is finished. A short review keeps it fresh."
    else:
        body = "Open Alverri and pick something to learn."
    return cfg["titles"][part], body + planner_tasks.reminder_line(now.date())


def notify(reminder_id: int | None = None) -> bool:
    """Show the notification. A task left over from a deleted or switched-off reminder stays silent."""
    if reminder_id is not None:
        reminder = get(reminder_id)
        if not reminder or not reminder["enabled"]:
            return False
    windows.toast(*message(datetime.now()))
    return True
