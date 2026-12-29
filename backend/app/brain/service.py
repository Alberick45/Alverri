from __future__ import annotations

from datetime import date
from typing import Any

from ..db import connect
from ..planner.config import load_learner_config


def list_explanations(topic_id: int | None = None) -> list[dict[str, Any]]:
    with connect() as conn:
        if topic_id is None:
            rows = conn.execute(
                """SELECT e.id, e.topic_id, e.text, e.created_at, t.title AS topic_title
                   FROM explanation e JOIN topic t ON t.id=e.topic_id
                   ORDER BY e.created_at DESC, e.id DESC"""
            ).fetchall()
        else:
            rows = conn.execute(
                """SELECT e.id, e.topic_id, e.text, e.created_at, t.title AS topic_title
                   FROM explanation e JOIN topic t ON t.id=e.topic_id
                   WHERE e.topic_id=? ORDER BY e.created_at DESC, e.id DESC""",
                (topic_id,),
            ).fetchall()
        return [dict(r) for r in rows]


def add_explanation(topic_id: int, text: str) -> dict[str, Any]:
    text = (text or "").strip()
    if not text:
        raise ValueError("Explanation text is required")
    with connect() as conn:
        t = conn.execute("SELECT id FROM topic WHERE id=?", (topic_id,)).fetchone()
        if not t:
            raise ValueError("Topic not found")
        cur = conn.execute("INSERT INTO explanation (topic_id, text) VALUES (?, ?)", (topic_id, text))
        conn.commit()
        row = conn.execute(
            """SELECT e.id, e.topic_id, e.text, e.created_at, t.title AS topic_title
               FROM explanation e JOIN topic t ON t.id=e.topic_id WHERE e.id=?""",
            (cur.lastrowid,),
        ).fetchone()
        return dict(row)


def _upsert_pending(conn, statement: str, signal_count: int, threshold: int) -> None:
    # never resurrect rejected habits
    existing = conn.execute("SELECT id, status FROM habit WHERE statement=?", (statement,)).fetchone()
    if existing:
        if existing["status"] == "rejected":
            return
        if existing["status"] == "confirmed":
            conn.execute("UPDATE habit SET signal_count=? WHERE id=?", (signal_count, existing["id"]))
            return
        # pending: update count, but do NOT auto-confirm/apply
        conn.execute("UPDATE habit SET signal_count=? WHERE id=?", (signal_count, existing["id"]))
        return
    status = "pending"  # even above threshold, user must confirm before it applies
    conn.execute(
        "INSERT INTO habit (statement, signal_count, status) VALUES (?, ?, ?)",
        (statement, signal_count, status),
    )


def detect_habits() -> list[dict[str, Any]]:
    cfg = load_learner_config()
    with connect() as conn:
        # signal: many attempts with low score -> prefers step-by-step guidance
        rows = conn.execute("SELECT score FROM attempt ORDER BY id DESC LIMIT 50").fetchall()
        scores = [float(r["score"]) for r in rows]
        low = sum(1 for s in scores if s < cfg.struggling_below)
        total = len(scores)

        if total >= 1:
            # neutral statements; status stays pending until user confirms (even above threshold)
            _upsert_pending(conn, "I learn better when ideas are broken into small steps.", low, cfg.habit_threshold)
            _upsert_pending(conn, "I benefit from a quick recall check after learning.", total, cfg.habit_threshold)

        # signal: repeated study on same topic
        top = conn.execute(
            """SELECT t.title, COUNT(a.id) as n FROM attempt a JOIN topic t ON t.id=a.topic_id
               GROUP BY a.topic_id ORDER BY n DESC LIMIT 1"""
        ).fetchone()
        if top and int(top["n"]) >= 2:
            _upsert_pending(conn, f"I make progress on {top['title']} with repeated short sessions.", int(top["n"]), cfg.habit_threshold)

        conn.commit()
        rows = conn.execute("SELECT id, statement, signal_count, status FROM habit ORDER BY status='pending' DESC, signal_count DESC, id DESC").fetchall()
        return [dict(r) for r in rows]


def list_habits() -> list[dict[str, Any]]:
    return detect_habits()


def set_habit_status(habit_id: int, status: str) -> dict[str, Any]:
    if status not in ("pending", "confirmed", "rejected"):
        raise ValueError("Invalid status")
    with connect() as conn:
        row = conn.execute("SELECT id FROM habit WHERE id=?", (habit_id,)).fetchone()
        if not row:
            raise ValueError("Habit not found")
        conn.execute("UPDATE habit SET status=? WHERE id=?", (status, habit_id))
        conn.commit()
        out = conn.execute("SELECT id, statement, signal_count, status FROM habit WHERE id=?", (habit_id,)).fetchone()
        return dict(out)


def export_all() -> dict[str, Any]:
    with connect() as conn:
        def all_rows(table: str) -> list[dict[str, Any]]:
            return [dict(r) for r in conn.execute(f"SELECT * FROM {table}").fetchall()]  # table names are internal constants
        return {
            "exported_at": date.today().isoformat(),
            "learner": all_rows("learner"),
            "courses": all_rows("course"),
            "topics": all_rows("topic"),
            "topic_links": all_rows("topic_link"),
            "resources": all_rows("resource"),
            "activities": all_rows("activity"),
            "attempts": all_rows("attempt"),
            "explanations": all_rows("explanation"),
            "habits": all_rows("habit"),
            "topic_notes": all_rows("topic_note"),
            "topic_questions": all_rows("topic_question"),
            "topic_links_saved": all_rows("topic_link_ref"),
            "topic_research": all_rows("topic_research_item"),
            "topic_sources": all_rows("topic_source"),
            "practice": all_rows("practice_check"),
            "research_boards": all_rows("research_board"),
            "research_sources": all_rows("research_source"),
            "research_findings": all_rows("research_finding"),
        }
