from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from ..db import connect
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


def compute_states(topics: list[dict[str, Any]], attempts: list[dict[str, Any]], credits_by_course: dict[int, float], cfg, today: date) -> list[TopicState]:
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


def build_plan(topics: list[dict[str, Any]], attempts: list[dict[str, Any]], credits_by_course: dict[int, float], minutes_available: int, today: date, cfg=None) -> list[dict[str, Any]]:
    cfg = cfg or load_learner_config()
    states = compute_states(topics, attempts, credits_by_course, cfg, today)
    candidates = [s for s in states if s.weak or s.due or s.is_new] or states[:]
    candidates.sort(key=lambda s: (_priority(s), s.title.lower()), reverse=True)

    plan: list[dict[str, Any]] = []
    remaining = max(0, int(minutes_available))
    block = 15 if remaining >= 30 else 10
    min_block = 10

    i = 0
    while remaining >= min_block and candidates and i < len(candidates) * 4:
        s = candidates[i % len(candidates)]
        if plan and plan[-1]["topic_id"] == s.id and len(candidates) > 1:
            i += 1
            continue
        minutes = min(block, remaining)
        if minutes < min_block:
            break
        activity_type, reason = _activity_for(s, today)
        plan.append({"type": activity_type, "topic_id": s.id, "topic_title": s.title, "minutes": minutes, "reason": reason, "status": "planned", "date": today.isoformat()})
        remaining -= minutes
        i += 1

    if not plan and states and minutes_available > 0:
        s = candidates[0]
        activity_type, reason = _activity_for(s, today)
        plan.append({"type": activity_type, "topic_id": s.id, "topic_title": s.title, "minutes": min(minutes_available, 10), "reason": reason, "status": "planned", "date": today.isoformat()})

    total = sum(p["minutes"] for p in plan)
    if total > minutes_available and plan:
        plan[-1]["minutes"] -= (total - minutes_available)
        if plan[-1]["minutes"] <= 0:
            plan.pop()
    return plan


def _fetch_inputs():
    with connect() as conn:
        topics = [dict(r) for r in conn.execute(
            """SELECT t.id, t.title, t.kind, t.course_id, c.credits AS course_credits
               FROM topic t LEFT JOIN course c ON c.id=t.course_id
               WHERE COALESCE(c.status,'active') NOT IN ('done','archived','deleted')
               ORDER BY t.title COLLATE NOCASE"""
        ).fetchall()]
        attempts = [dict(r) for r in conn.execute("SELECT id, topic_id, score, seconds, date FROM attempt ORDER BY date, id").fetchall()]
        courses = [dict(r) for r in conn.execute("SELECT id, title, credits, COALESCE(status,'active') AS status FROM course WHERE COALESCE(status,'active') NOT IN ('done','archived','deleted')").fetchall()]
    credits_by_course = {int(c["id"]): float(c.get("credits") or 0) for c in courses}
    for t in topics:
        if t.get("course_id") is not None and t.get("course_credits") is not None:
            credits_by_course[int(t["course_id"])] = float(t["course_credits"])
    return topics, attempts, credits_by_course


def _save_plan(today: date, plan: list[dict[str, Any]]) -> list[dict[str, Any]]:
    saved: list[dict[str, Any]] = []
    with connect() as conn:
        for p in plan:
            cur = conn.execute(
                "INSERT INTO activity (type, topic_id, minutes, reason, status, date) VALUES (?, ?, ?, ?, 'planned', ?)",
                (p["type"], p["topic_id"], p["minutes"], p["reason"], today.isoformat()),
            )
            saved.append({**p, "id": int(cur.lastrowid)})
        conn.commit()
    return saved


def get_or_create_today_plan(today: date, minutes_available: int) -> list[dict[str, Any]]:
    with connect() as conn:
        rows = [dict(r) for r in conn.execute(
            """SELECT a.id, a.type, a.topic_id, a.minutes, a.reason, a.status, a.date, t.title AS topic_title
               FROM activity a LEFT JOIN topic t ON t.id=a.topic_id WHERE a.date = ? ORDER BY a.id""",
            (today.isoformat(),),
        ).fetchall()]
    if rows:
        return rows
    topics, attempts, credits_by_course = _fetch_inputs()
    plan = build_plan(topics, attempts, credits_by_course, minutes_available, today)
    return _save_plan(today, plan)


def reshuffle_today_plan(today: date, minutes_available: int) -> list[dict[str, Any]]:
    with connect() as conn:
        conn.execute("DELETE FROM activity WHERE date = ? AND status = 'planned'", (today.isoformat(),))
        conn.commit()
    topics, attempts, credits_by_course = _fetch_inputs()
    plan = build_plan(topics, attempts, credits_by_course, minutes_available, today)
    return _save_plan(today, plan)


def mark_done(activity_id: int) -> dict[str, Any] | None:
    with connect() as conn:
        conn.execute("UPDATE activity SET status='done' WHERE id=?", (activity_id,))
        conn.commit()
        row = conn.execute(
            """SELECT a.id, a.type, a.topic_id, a.minutes, a.reason, a.status, a.date, t.title AS topic_title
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
    with connect() as conn:
        if topic_id is not None:
            t = conn.execute("SELECT id FROM topic WHERE id=?", (topic_id,)).fetchone()
            if not t:
                raise ValueError("Topic not found")
        cur = conn.execute(
            "INSERT INTO activity (type, topic_id, minutes, reason, status, date) VALUES (?, ?, ?, ?, 'planned', ?)",
            (activity_type, topic_id, int(minutes), reason, date_str),
        )
        conn.commit()
        row = conn.execute(
            """SELECT a.id, a.type, a.topic_id, a.minutes, a.reason, a.status, a.date, t.title AS topic_title
               FROM activity a LEFT JOIN topic t ON t.id=a.topic_id WHERE a.id=?""",
            (cur.lastrowid,),
        ).fetchone()
        return dict(row)


def list_activities(date_str: str) -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute(
            """SELECT a.id, a.type, a.topic_id, a.minutes, a.reason, a.status, a.date, t.title AS topic_title
               FROM activity a LEFT JOIN topic t ON t.id=a.topic_id WHERE a.date=? ORDER BY a.id""",
            (date_str,),
        ).fetchall()
        return [dict(r) for r in rows]

