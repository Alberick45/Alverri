"""Saved material for one topic: notes, links, questions and research."""
from __future__ import annotations

from typing import Any

from ..db import connect

_QUERIES = {
    "notes": "SELECT id, text, source_label FROM topic_note WHERE topic_id=? ORDER BY id",
    "links": "SELECT id, url, why, source_label FROM topic_link_ref WHERE topic_id=? ORDER BY id",
    "questions": "SELECT id, question, answer, source_label FROM topic_question WHERE topic_id=? ORDER BY id",
    "research": "SELECT id, question, finding, source_text, source_label FROM topic_research_item WHERE topic_id=? ORDER BY id",
}


def get_topic_content(topic_id: int) -> dict[str, list[dict[str, Any]]]:
    with connect() as conn:
        return {key: [dict(r) for r in conn.execute(sql, (topic_id,))] for key, sql in _QUERIES.items()}


def add_question(topic_id: int, question: str, answer: str) -> dict[str, Any]:
    question, answer = question.strip(), answer.strip()
    if not question or not answer:
        raise ValueError("A card needs a question and an answer")
    with connect() as conn:
        if not conn.execute("SELECT 1 FROM topic WHERE id=?", (topic_id,)).fetchone():
            raise ValueError("Topic not found")
        cur = conn.execute(
            "INSERT INTO topic_question (topic_id, question, answer, source_label) VALUES (?,?,?,'mine')",
            (topic_id, question, answer),
        )
        conn.commit()
        return {"id": cur.lastrowid, "question": question, "answer": answer, "source_label": "mine"}
