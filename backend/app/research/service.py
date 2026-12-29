from __future__ import annotations

from typing import Any

from ..db import connect
from ..imports import content

SOURCE_FIELDS = ("title", "authors", "year", "venue", "url", "doi")


def list_topics() -> list[dict[str, Any]]:
    """Research topics, plus any topic that already has research saved on it."""
    with connect() as conn:
        rows = conn.execute(
            """SELECT t.id, t.title FROM topic t
               WHERE t.status NOT IN ('archived','deleted') AND (
                 t.kind='research'
                 OR t.id IN (SELECT topic_id FROM topic_research_item)
                 OR t.id IN (SELECT topic_id FROM research_board)
                 OR t.id IN (SELECT topic_id FROM research_source)
                 OR t.id IN (SELECT topic_id FROM research_finding))
               ORDER BY t.title COLLATE NOCASE"""
        ).fetchall()
        return [dict(r) for r in rows]


def _require_topic(conn, topic_id: int) -> str:
    row = conn.execute("SELECT title FROM topic WHERE id=?", (topic_id,)).fetchone()
    if not row:
        raise ValueError("Topic not found")
    return row["title"]


def get_board(topic_id: int) -> dict[str, Any]:
    with connect() as conn:
        title = _require_topic(conn, topic_id)
        board = conn.execute("SELECT question, draft FROM research_board WHERE topic_id=?", (topic_id,)).fetchone()
        sources = [dict(r) for r in conn.execute("SELECT * FROM research_source WHERE topic_id=? ORDER BY id", (topic_id,))]
        findings = [dict(r) for r in conn.execute("SELECT * FROM research_finding WHERE topic_id=? ORDER BY id", (topic_id,))]
    return {
        "topic_id": topic_id, "title": title,
        "question": board["question"] if board else "", "draft": board["draft"] if board else "",
        "sources": sources, "findings": findings,
        "imported": content.get_topic_content(topic_id)["research"],
    }


def save_board(topic_id: int, question: str, draft: str) -> None:
    with connect() as conn:
        _require_topic(conn, topic_id)
        conn.execute("""INSERT INTO research_board (topic_id, question, draft) VALUES (?,?,?)
                        ON CONFLICT(topic_id) DO UPDATE SET question=excluded.question, draft=excluded.draft""", (topic_id, question, draft))
        conn.commit()


def add_source(topic_id: int, data: dict[str, str], unchecked: bool = False) -> int:
    values = [str(data.get(f) or "").strip() for f in SOURCE_FIELDS]
    if not values[0]:
        raise ValueError("A source needs a title")
    with connect() as conn:
        _require_topic(conn, topic_id)
        cur = conn.execute(f"INSERT INTO research_source (topic_id, {', '.join(SOURCE_FIELDS)}, unchecked) VALUES (?,?,?,?,?,?,?,?)", (topic_id, *values, int(unchecked)))
        conn.commit()
        return int(cur.lastrowid)


def add_finding(topic_id: int, text: str, source_id: int | None) -> int:
    if not text.strip():
        raise ValueError("Write the finding first")
    with connect() as conn:
        _require_topic(conn, topic_id)
        if source_id and not conn.execute("SELECT 1 FROM research_source WHERE id=? AND topic_id=?", (source_id, topic_id)).fetchone():
            raise ValueError("That source is not on this board")
        cur = conn.execute("INSERT INTO research_finding (topic_id, text, source_id) VALUES (?,?,?)", (topic_id, text.strip(), source_id))
        conn.commit()
        return int(cur.lastrowid)


def remove(table: str, item_id: int) -> None:
    if table not in ("research_source", "research_finding"):
        raise ValueError("Unknown item")
    with connect() as conn:
        conn.execute(f"DELETE FROM {table} WHERE id=?", (item_id,))
        conn.commit()


def mark_checked(source_id: int) -> None:
    with connect() as conn:
        conn.execute("UPDATE research_source SET unchecked=0 WHERE id=?", (source_id,))
        conn.commit()


def checked_only(board: dict[str, Any]) -> dict[str, Any]:
    """What may be exported: no unchecked sources, and no findings that rest on one."""
    doubtful = {s["id"] for s in board["sources"] if s["unchecked"]}
    return {**board, "sources": [s for s in board["sources"] if s["id"] not in doubtful],
            "findings": [f for f in board["findings"] if f["source_id"] not in doubtful]}
