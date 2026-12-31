from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from ..db import connect
from ..imports import content
from ..library import passages as library_passages
from ..models.service import generate as model_generate, get_provider_status
from ..planner.config import load_learner_config
from . import practice


def _today() -> date:
    return date.today()


def get_topic(topic_id: int) -> dict[str, Any] | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT t.id, t.title, t.kind, t.course_id, c.title AS course_title FROM topic t LEFT JOIN course c ON c.id=t.course_id WHERE t.id=?",
            (topic_id,),
        ).fetchone()
        return dict(row) if row else None


def list_topics_for_study() -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute(
            """SELECT t.id, t.title, t.kind, CASE WHEN c.status='research' THEN NULL ELSE c.title END AS course_title,
                      tp.mastery, tp.next_review_date, tp.attempts_count
               FROM topic t
               LEFT JOIN course c ON c.id=t.course_id
               LEFT JOIN topic_progress tp ON tp.topic_id = t.id
               WHERE t.status NOT IN ('archived','deleted')
               ORDER BY (tp.next_review_date IS NULL) ASC, tp.next_review_date ASC, t.id"""
        ).fetchall()
        return [dict(r) for r in rows]


def _family(topic_id: int) -> dict[str, list[dict[str, Any]]]:
    """Parents and subtopics of a topic, so studying one knows what sits around it."""
    with connect() as conn:
        def linked(mine: str, other: str) -> list[dict[str, Any]]:
            return [dict(r) for r in conn.execute(
                f"""SELECT t.id, t.title FROM topic_link l JOIN topic t ON t.id=l.{other}
                    WHERE l.{mine}=? AND t.status NOT IN ('archived','deleted') ORDER BY t.id""", (topic_id,))]
        return {"parents": linked("child_id", "parent_id"), "children": linked("parent_id", "child_id")}


def get_practice(topic_id: int) -> list[dict[str, Any]]:
    m = get_material(topic_id)
    names = {key: [t["title"] for t in value] for key, value in m["family"].items()}
    generated = practice.build_items(m["topic"], names["children"], names["parents"], m["passages"],
                                     len(m["questions"]), [n["text"] for n in m["notes"]])
    return practice.checklist(topic_id, generated)


def get_material(topic_id: int) -> dict[str, Any]:
    """Everything the learner can study for a topic, all from saved sources."""
    topic = get_topic(topic_id)
    if not topic:
        raise ValueError("Topic not found")
    cfg = load_learner_config()
    passages = library_passages.passages_for_topic(topic_id, topic["course_id"], topic["title"], cfg.passages_per_topic)
    status = get_provider_status()
    return {
        "topic": topic,
        "passages": passages,
        "progress": get_progress(topic_id),
        "model_ready": status["provider"] != "fake",
        "family": _family(topic_id),
        **content.get_topic_content(topic_id),
    }


def _model_inputs(topic_id: int) -> tuple[str, list[str], list[str]]:
    """Title, note text and source labels. Unlinked library files are never sent to a model."""
    m = get_material(topic_id)
    notes = [n["text"] for n in m["notes"]][:12]
    labels = [f"Your imported notes ({len(notes)}, unchecked)"] if notes else []
    for p in m["passages"]:
        if not p["linked"]:
            continue
        notes.append(p["text"])
        section = (p.get("page_or_section") or "").strip()
        label = f"{p['title']} - {section}" if section else p["title"]
        if label not in labels:
            labels.append(label)
    return m["topic"]["title"], notes, labels or ["No saved material yet - link a file or import notes for this topic."]


def _generate(task: str, topic_id: int, level: str) -> dict[str, Any]:
    title, notes, labels = _model_inputs(topic_id)
    out = model_generate(task, {"topic": title, "level": level, "notes": notes})
    out.update(sources=labels, topic_id=topic_id, topic_title=title, level=level)
    return out


def build_lesson(topic_id: int, level: str = "beginner") -> dict[str, Any]:
    return _generate("lesson", topic_id, level)


def build_quiz(topic_id: int, level: str = "beginner") -> dict[str, Any]:
    return _generate("quiz_question", topic_id, level)


def progress_map() -> dict[int, dict[str, Any]]:
    with connect() as conn:
        return {int(r["topic_id"]): dict(r) for r in conn.execute("SELECT * FROM topic_progress")}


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
