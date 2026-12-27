from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from ..db import connect
from ..models.service import generate as model_generate
from ..planner.config import load_learner_config


def _today() -> date:
    return date.today()


def _sources_for_topic(conn, topic_id: int) -> list[dict[str, str]]:
    rows = conn.execute(
        """SELECT r.title, r.path_or_url, rc.page_or_section, rc.text
           FROM topic_resource tr
           JOIN resource r ON r.id = tr.resource_id
           LEFT JOIN resource_chunk rc ON rc.resource_id = r.id
           WHERE tr.topic_id = ?
           ORDER BY r.title, rc.chunk_index LIMIT 6""",
        (topic_id,),
    ).fetchall()
    return [dict(r) for r in rows]


def get_topic(topic_id: int) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT t.id, t.title, t.kind, c.title AS course_title FROM topic t LEFT JOIN course c ON c.id=t.course_id WHERE t.id=?",
            (topic_id,),
        ).fetchone()
        return dict(row) if row else None


def list_topics_for_study() -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute(
            """SELECT t.id, t.title, t.kind, c.title AS course_title,
                      tp.mastery, tp.next_review_date, tp.attempts_count
               FROM topic t
               LEFT JOIN course c ON c.id=t.course_id
               LEFT JOIN topic_progress tp ON tp.topic_id = t.id
               ORDER BY (tp.next_review_date IS NULL) DESC, tp.next_review_date ASC, t.title COLLATE NOCASE"""
        ).fetchall()
        return [dict(r) for r in rows]


def build_lesson(topic_id: int, level: str = "beginner") -> dict[str, Any]:
    cfg = load_learner_config()
    with connect() as conn:
        topic = conn.execute("SELECT id, title FROM topic WHERE id=?", (topic_id,)).fetchone()
        if not topic:
            raise ValueError("Topic not found")
        src_rows = _sources_for_topic(conn, topic_id)
    notes = [r["text"] for r in src_rows if r.get("text")]
    source_labels = []
    for r in src_rows:
        label = r["title"]
        sec = (r.get("page_or_section") or "").strip()
        if sec:
            label = f"{label} - {sec}"
        if label not in source_labels:
            source_labels.append(label)
    if not source_labels:
        source_labels = ["No linked notes yet - add sources in Knowledge tree."]

    out = model_generate("lesson", {"topic": topic["title"], "level": level, "notes": notes[:4]})
    # ensure sources present
    out["sources"] = source_labels
    out["topic_id"] = topic_id
    out["topic_title"] = topic["title"]
    out["level"] = level
    return out


def build_quiz(topic_id: int, level: str = "beginner") -> dict[str, Any]:
    with connect() as conn:
        topic = conn.execute("SELECT id, title FROM topic WHERE id=?", (topic_id,)).fetchone()
        if not topic:
            raise ValueError("Topic not found")
        src_rows = _sources_for_topic(conn, topic_id)
    notes = [r["text"] for r in src_rows if r.get("text")]
    source_labels = []
    for r in src_rows:
        label = r["title"]
        sec = (r.get("page_or_section") or "").strip()
        if sec:
            label = f"{label} - {sec}"
        if label not in source_labels:
            source_labels.append(label)
    if not source_labels:
        source_labels = ["No linked notes yet - add sources in Knowledge tree."]

    out = model_generate("quiz_question", {"topic": topic["title"], "level": level, "notes": notes[:4]})
    out["sources"] = source_labels
    out["topic_id"] = topic_id
    out["topic_title"] = topic["title"]
    out["level"] = level
    return out


def record_attempt(topic_id: int, score: float, seconds: int = 0, today: date | None = None) -> dict[str, Any]:
    cfg = load_learner_config()
    today = today or _today()
    score = max(0.0, min(100.0, float(score)))
    with connect() as conn:
        topic = conn.execute("SELECT id FROM topic WHERE id=?", (topic_id,)).fetchone()
        if not topic:
            raise ValueError("Topic not found")
        conn.execute(
            "INSERT INTO attempt (topic_id, score, seconds, date) VALUES (?, ?, ?, ?)",
            (topic_id, score, int(seconds), today.isoformat()),
        )
        rows = conn.execute("SELECT score FROM attempt WHERE topic_id=? ORDER BY id DESC LIMIT 10", (topic_id,)).fetchall()
        scores = [float(r["score"]) for r in rows]
        mastery = sum(scores) / len(scores) if scores else score

        # next review: wrong/weak -> sooner
        if mastery < cfg.struggling_below or score < cfg.struggling_below:
            gap = cfg.review_gap_days[0]  # soonest
        elif mastery < cfg.advanced_above:
            gap = cfg.review_gap_days[min(2, len(cfg.review_gap_days) - 1)]
        else:
            gap = cfg.review_gap_days[min(4, len(cfg.review_gap_days) - 1)]
        next_review = (today + timedelta(days=gap)).isoformat()

        existing = conn.execute("SELECT topic_id FROM topic_progress WHERE topic_id=?", (topic_id,)).fetchone()
        if existing:
            conn.execute(
                "UPDATE topic_progress SET mastery=?, next_review_date=?, last_seen=?, attempts_count=attempts_count+1 WHERE topic_id=?",
                (mastery, next_review, today.isoformat(), topic_id),
            )
        else:
            conn.execute(
                "INSERT INTO topic_progress (topic_id, mastery, next_review_date, last_seen, attempts_count) VALUES (?, ?, ?, ?, 1)",
                (topic_id, mastery, next_review, today.isoformat()),
            )
        conn.commit()
        progress = conn.execute("SELECT * FROM topic_progress WHERE topic_id=?", (topic_id,)).fetchone()
        return {"topic_id": topic_id, "score": score, "mastery": mastery, "next_review_date": next_review, "progress": dict(progress)}


def get_progress(topic_id: int) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute("SELECT * FROM topic_progress WHERE topic_id=?", (topic_id,)).fetchone()
        return dict(row) if row else None
