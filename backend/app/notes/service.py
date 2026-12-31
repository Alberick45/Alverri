from __future__ import annotations

import sqlite3
from contextlib import closing
from typing import Any

from ..db import connect
from ..textmatch import where


def list_notes(topic_id: int) -> list[dict[str, Any]]:
    with closing(connect()) as conn:
        rows = conn.execute("SELECT * FROM saved_answer WHERE topic_id = ? ORDER BY id DESC", (topic_id,)).fetchall()
    return [dict(r) for r in rows]


def add_note(topic_id: int, title: str, kind: str, body: str) -> dict[str, Any]:
    if not body.strip():
        raise ValueError("There is nothing to save.")
    if kind not in ("text", "page"):
        raise ValueError("Unknown kind of note.")
    with closing(connect()) as conn:
        try:
            with conn:
                new = conn.execute("INSERT INTO saved_answer (topic_id, title, kind, body) VALUES (?, ?, ?, ?)",
                                   (topic_id, title.strip() or "Saved answer", kind, body)).lastrowid
        except sqlite3.IntegrityError:
            raise ValueError("That topic no longer exists.")
        return dict(conn.execute("SELECT * FROM saved_answer WHERE id = ?", (new,)).fetchone())


def delete_note(note_id: int) -> None:
    with closing(connect()) as conn, conn:
        conn.execute("DELETE FROM saved_answer WHERE id = ?", (note_id,))


def search(words: list[str], every: bool, limit: int) -> list[dict[str, Any]]:
    test, params = where("title || ' ' || body", words, every)
    with closing(connect()) as conn:
        rows = conn.execute(f"SELECT topic_id, title, body AS text FROM saved_answer WHERE kind = 'text' AND {test} ORDER BY id DESC LIMIT ?", (*params, limit)).fetchall()
    return [dict(r) for r in rows]
