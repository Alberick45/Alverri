from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from ..db import connect
from ..quiz import service as quiz_service
from ..tree import guide
from . import tasks, timetable
from .config import load_learner_config


@dataclass
class TopicState:
    id: int
    title: str
    kind: str
    course_id: int | None
    credits: float
    mastery: float | None
    last_attempt: date | None
    due: bool
    weak: bool
    is_new: bool


def _parse_date(value: str | None) -> date | None:
    if not value:
        return None
    return datetime.strptime(value, "%Y-%m-%d").date()


def compute_states(topics: list[dict[str, Any]], attempts: list[dict[str, Any]], credits_by_course: dict[int, float], cfg, today: date, next_reviews: dict[int, str] | None = None) -> list[TopicState]:
    by_topic: dict[int, list[dict[str, Any]]] = {}
    for a in attempts:
        by_topic.setdefault(int(a["topic_id"]), []).append(a)
    states: list[TopicState] = []
    for t in topics:
        tid = int(t["id"])
        rows = sorted(by_topic.get(tid, []), key=lambda r: (str(r["date"]), int(r["id"])))
        scores = [float(r["score"]) for r in rows]
        mastery = (sum(scores) / len(scores)) if scores else None
        last = _parse_date(rows[-1]["date"]) if rows else None
        is_new = mastery is None
        weak = mastery is not None and mastery < cfg.struggling_below
        due = False
        if last is not None:
            if mastery is None:
                gap = cfg.review_gap_days[0]
            elif mastery < cfg.struggling_below:
                gap = cfg.review_gap_days[0]
            elif mastery < cfg.advanced_above:
                gap = cfg.review_gap_days[min(2, len(cfg.review_gap_days) - 1)]
            else:
                gap = cfg.review_gap_days[min(4, len(cfg.review_gap_days) - 1)]
            due = (today - last).days >= gap
        # the Study room saves the next review date; use it so both screens agree
        saved = (next_reviews or {}).get(tid)
        if saved:
            due = today >= _parse_date(saved)
        states.append(TopicState(
            id=tid, title=str(t["title"]), kind=str(t.get("kind") or "school"),
            course_id=t.get("course_id"),
            credits=float(credits_by_course.get(t.get("course_id"), 0) or 0),
            mastery=mastery, last_attempt=last, due=due, weak=weak, is_new=is_new,
        ))
    return states


def _priority(state: TopicState) -> tuple:
    return (1 if state.weak else 0, 1 if state.due else 0, 1 if state.is_new else 0, state.credits)


def _activity_for(state: TopicState, today: date) -> tuple[str, str]:
    if state.is_new:
        return ("learn", f"New topic - start with a clear introduction to {state.title}.")
    if state.weak:
        return ("recall", f"Weak area (avg {state.mastery:.0f}%) - practice recall to strengthen {state.title}.")
    if state.due:
        days = f"{(today - state.last_attempt).days} days" if state.last_attempt else "a while"
        return ("recall", f"Due for spaced review - last practiced {days} ago for {state.title}.")
    return ("practice", f"Keep {state.title} fresh with a quick practice session.")


def build_plan(topics: list[dict[str, Any]], attempts: list[dict[str, Any]], credits_by_course: dict[int, float], minutes_available: int, today: date, cfg=None, next_reviews: dict[int, str] | None = None) -> list[dict[str, Any]]:
    cfg = cfg or load_learner_config()
    states = compute_states(topics, attempts, credits_by_course, cfg, today, next_reviews)
    candidates = [s for s in states if s.weak or s.due or s.is_new] or states[:]
    candidates.sort(key=lambda s: s.id)
    candidates.sort(key=_priority, reverse=True)
    remaining = max(0, int(minutes_available))
    if not candidates or remaining <= 0:
        return []

    # each topic appears once; spare time is shared, up to the longest useful block
    count = max(1, min(len(candidates), remaining // cfg.block_minutes))
    minutes = min(cfg.max_block_minutes, remaining // count)
    plan: list[dict[str, Any]] = []
    for s in candidates[:count]:
        activity_type, reason = _activity_for(s, today)
        plan.append({"type": activity_type, "topic_id": s.id, "topic_title": s.title, "minutes": minutes, "reason": reason, "status": "planned", "date": today.isoformat()})
    return plan


def _fetch_inputs(only_current: bool = False):
    current = guide.current() if only_current else None
    with connect() as conn:
        topics = [dict(r) for r in conn.execute(
            """SELECT t.id, t.title, CASE WHEN c.status='research' THEN 'research' ELSE t.kind END AS kind,
                      CASE WHEN c.status='research' THEN NULL ELSE t.course_id END AS course_id, c.credits AS course_credits
               FROM topic t LEFT JOIN course c ON c.id=t.course_id
               WHERE COALESCE(c.status,'active') NOT IN ('done','archived','deleted')
                 AND t.status NOT IN ('archived','deleted')
               ORDER BY t.title COLLATE NOCASE"""
        ).fetchall()]
        attempts = [dict(r) for r in conn.execute("SELECT id, topic_id, score, seconds, date FROM attempt ORDER BY date, id").fetchall()]
        courses = [dict(r) for r in conn.execute("SELECT id, title, credits, COALESCE(status,'active') AS status FROM course WHERE COALESCE(status,'active') NOT IN ('done','archived','deleted','research')").fetchall()]
    if current is not None:
        topics = [t for t in topics if t["course_id"] is None or t["course_id"] in current]
    credits_by_course = {int(c["id"]): float(c.get("credits") or 0) for c in courses}
    for t in topics:
        if t.get("course_id") is not None and t.get("course_credits") is not None:
            credits_by_course[int(t["course_id"])] = float(t["course_credits"])
    return topics, attempts, credits_by_course


def _next_reviews() -> dict[int, str]:
    return {tid: p["next_review_date"] for tid, p in quiz_service.progress_map().items() if p["next_review_date"]}


def _save_plan(today: date, plan: list[dict[str, Any]]) -> list[dict[str, Any]]:
    saved: list[dict[str, Any]] = []
    with connect() as conn:
        for p in plan:
            cur = conn.execute(
                "INSERT INTO activity (type, topic_id, task_id, minutes, reason, status, date) VALUES (?, ?, ?, ?, ?, 'planned', ?)",
                (p["type"], p["topic_id"], p.get("task_id"), p["minutes"], p["reason"], today.isoformat()),
            )
            saved.append({**p, "id": int(cur.lastrowid)})
        conn.commit()
    return saved


def _timetable_plan(today: date, skip: set[int] = frozenset(), avoid: set[int] = frozenset(), spent: int = 0, available: int | None = None) -> list[dict[str, Any]]:
    cfg = load_learner_config()
    limits = timetable.settings()
    topics, attempts, credits_by_course = _fetch_inputs()
    minutes = available if available is not None else sum(s["minutes"] for s in timetable.today_slots(today)) - spent
    least, smallest = limits["least_items"], limits["least_block"]
    have = list_activities(today.isoformat())
    # deadlines and your interest first, but never so much that a course and research have no room
    plan = []
    room = max(minutes - 2 * smallest, min(minutes, smallest))
    for t in tasks.share(today, room, min(cfg.block_minutes, max(smallest, minutes // least)), skip={a["task_id"] for a in have if a["task_id"]}):
        plan.append({"type": "do", "topic_id": t["topic_id"], "task_id": t["task_id"], "topic_title": t["title"], "minutes": t["minutes"],
                     "reason": t["reason"], "status": "planned", "date": today.isoformat()})
        minutes -= t["minutes"]
        skip = skip | {t["topic_id"]}
    wanted = max(1, least - len(plan) - len(have))
    if minutes < smallest and plan:
        return plan
    # shorter blocks rather than fewer things
    block = max(smallest, min(cfg.block_minutes, minutes // wanted))
    states = compute_states([t for t in topics if t["id"] not in skip], attempts, credits_by_course, cfg, today, _next_reviews())
    for state, length, why in timetable.choose(states, today, minutes, block, cfg.max_block_minutes, avoid):
        kind, reason = _activity_for(state, today)
        if state.course_id is None:
            kind, reason = "research", f"From your research. {reason}"
        plan.append({"type": kind, "topic_id": state.id, "topic_title": state.title, "minutes": length,
                     "reason": f"{why} {reason}".strip(), "status": "planned", "date": today.isoformat()})
    return plan


def _suggest(today: date, available: int | None, avoid: set[int] = frozenset()) -> None:
    """Replace what has not been started with a fresh suggestion."""
    with connect() as conn:
        conn.execute("DELETE FROM activity WHERE date=? AND status='planned' AND picked=0", (today.isoformat(),))
        conn.commit()
    kept = list_activities(today.isoformat())
    spent = sum(a["minutes"] for a in kept)
    plan = _timetable_plan(today, skip={a["topic_id"] for a in kept}, avoid=avoid, spent=spent, available=None if available is None else available - spent)
    _save_plan(today, plan)
    timetable.remember(today, {p["topic_id"] for p in plan})
    timetable.offer(today)


def refresh(today: date) -> None:
    """Your courses, interests or settings changed: today's suggestion is made again when next opened."""
    if timetable.managed() and timetable.offered(today):
        with connect() as conn:
            conn.execute("DELETE FROM activity WHERE date=? AND status='planned' AND picked=0", (today.isoformat(),))
            conn.commit()
        timetable.forget(today)


def get_or_create_today_plan(today: date, minutes_available: int) -> list[dict[str, Any]]:
    if timetable.managed():
        if not timetable.offered(today):  # also replaces anything left from before
            _suggest(today, None if timetable.active() else minutes_available)
        timetable.status(today)
        return list_activities(today.isoformat())
    with connect() as conn:
        planned_before = conn.execute("SELECT 1 FROM activity WHERE date = ?", (today.isoformat(),)).fetchone()
    if planned_before:
        return list_activities(today.isoformat())
    topics, attempts, credits_by_course = _fetch_inputs(only_current=True)
    plan = build_plan(topics, attempts, credits_by_course, minutes_available, today, next_reviews=_next_reviews())
    return _save_plan(today, plan)


def preview_today_plan(today: date) -> list[dict[str, Any]]:
    """Today's plan without saving one, so a reminder never fixes the plan before you open the app."""
    saved = list_activities(today.isoformat())
    if saved:
        return saved
    if timetable.active():
        return _timetable_plan(today)
    minutes = load_learner_config().session_minutes.get("senior_high", 40)
    topics, attempts, credits_by_course = _fetch_inputs(only_current=True)
    return build_plan(topics, attempts, credits_by_course, int(minutes), today, next_reviews=_next_reviews())


def reshuffle_today_plan(today: date, minutes_available: int) -> list[dict[str, Any]]:
    if timetable.managed():
        if timetable.offered(today) and timetable.status(today)["accepted"]:
            raise ValueError("This day's plan is accepted. You can still add topics of your own.")
        _suggest(today, None if timetable.active() else minutes_available, avoid=timetable.shown(today))
        return list_activities(today.isoformat())
    with connect() as conn:
        conn.execute("DELETE FROM activity WHERE date = ? AND status = 'planned' AND picked = 0", (today.isoformat(),))
        conn.commit()
    done = list_activities(today.isoformat())
    done_topics = {a["topic_id"] for a in done}
    topics, attempts, credits_by_course = _fetch_inputs(only_current=True)
    topics = [t for t in topics if t["id"] not in done_topics]
    left = minutes_available - sum(a["minutes"] for a in done)
    plan = build_plan(topics, attempts, credits_by_course, left, today, next_reviews=_next_reviews())
    _save_plan(today, plan)
    return list_activities(today.isoformat())


def replan(today: date, minutes_left: int) -> list[dict[str, Any]]:
    """Your day changed: plan again for the time you really have, even after accepting."""
    if not timetable.managed():
        raise ValueError("Choose your courses or set a timetable first")
    with connect() as conn:
        conn.execute("DELETE FROM activity WHERE date=? AND status='planned' AND picked=0", (today.isoformat(),))
        conn.commit()
    kept = list_activities(today.isoformat())
    minutes = minutes_left - sum(a["minutes"] for a in kept if a["status"] != "done")
    _save_plan(today, _timetable_plan(today, skip={a["topic_id"] for a in kept}, available=minutes))
    timetable.offer(today)
    return list_activities(today.isoformat())


def mark_done(activity_id: int, minutes: int | None = None) -> dict[str, Any] | None:
    with connect() as conn:
        first = conn.execute("SELECT status FROM activity WHERE id=?", (activity_id,)).fetchone()
    if first and first["status"] != "done":
        if minutes:
            with connect() as conn:
                conn.execute("UPDATE activity SET minutes=? WHERE id=?", (minutes, activity_id))
                conn.commit()
        tasks.record(activity_id)
    with connect() as conn:
        conn.execute("UPDATE activity SET status='done' WHERE id=?", (activity_id,))
        conn.commit()
        row = conn.execute(
            """SELECT a.id, a.type, a.topic_id, a.minutes, a.reason, a.status, a.date, a.picked, a.task_id, COALESCE((SELECT title FROM study_task WHERE id=a.task_id), t.title) AS topic_title
               FROM activity a LEFT JOIN topic t ON t.id=a.topic_id WHERE a.id=?""",
            (activity_id,),
        ).fetchone()
        return dict(row) if row else None


def add_custom_activity(date_str: str, minutes: int, reason: str, activity_type: str = "do", topic_id: int | None = None) -> dict[str, Any]:
    reason = (reason or "").strip()
    if not reason:
        raise ValueError("A short plan/reason is required")
    if minutes <= 0:
        raise ValueError("Minutes must be greater than 0")
    allowed = {"learn", "recall", "research", "practice", "do"}
    if activity_type not in allowed:
        activity_type = "do"
    if topic_id is not None:
        timetable.check_pick(date_str, topic_id)
    with connect() as conn:
        if topic_id is not None:
            t = conn.execute("SELECT id FROM topic WHERE id=?", (topic_id,)).fetchone()
            if not t:
                raise ValueError("Topic not found")
        cur = conn.execute(
            "INSERT INTO activity (type, topic_id, minutes, reason, status, date, picked) VALUES (?, ?, ?, ?, 'planned', ?, 1)",
            (activity_type, topic_id, int(minutes), reason, date_str),
        )
        conn.commit()
        row = conn.execute(
            """SELECT a.id, a.type, a.topic_id, a.minutes, a.reason, a.status, a.date, a.picked, a.task_id, COALESCE((SELECT title FROM study_task WHERE id=a.task_id), t.title) AS topic_title
               FROM activity a LEFT JOIN topic t ON t.id=a.topic_id WHERE a.id=?""",
            (cur.lastrowid,),
        ).fetchone()
        return dict(row)


def remove_picked(activity_id: int) -> None:
    """What you added can always be taken off; a suggestion only until its day is accepted."""
    with connect() as conn:
        row = conn.execute("SELECT date, picked FROM activity WHERE id=?", (activity_id,)).fetchone()
    if not row or (not row["picked"] and (not timetable.managed() or timetable.status(date.fromisoformat(row["date"]))["accepted"])):
        return
    with connect() as conn:
        conn.execute("DELETE FROM activity WHERE id=? AND status='planned'", (activity_id,))


def done_history(since: date) -> list[dict[str, Any]]:
    """Finished activities per day, for the study calendar on Today."""
    with connect() as conn:
        rows = conn.execute(
            """SELECT date, COUNT(*) AS done, SUM(minutes) AS minutes FROM activity
               WHERE status='done' AND date >= ? GROUP BY date ORDER BY date""",
            (since.isoformat(),),
        ).fetchall()
        return [dict(r) for r in rows]


def list_activities(date_str: str) -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute(
            """SELECT a.id, a.type, a.topic_id, a.minutes, a.reason, a.status, a.date, a.picked, a.task_id, COALESCE((SELECT title FROM study_task WHERE id=a.task_id), t.title) AS topic_title
               FROM activity a LEFT JOIN topic t ON t.id=a.topic_id
               WHERE a.date=? AND (a.status='done' OR COALESCE(t.status,'active') NOT IN ('archived','deleted'))
               ORDER BY a.id""",
            (date_str,),
        ).fetchall()
        return [dict(r) for r in rows]

