"""Add the chapters and sections you ticked to the tree, remembering their pages."""
from __future__ import annotations

from typing import Any

from ..db import connect
from ..imports.parser import norm_topic_name


def existing_names() -> set[str]:
    with connect() as conn:
        return {norm_topic_name(r["title"]) for r in conn.execute("SELECT title FROM topic WHERE status NOT IN ('archived','deleted')")}


def add_from_file(resource_id: int, course_id: int | None, entries: list[dict[str, Any]]) -> dict[str, int]:
    added = reused = 0
    with connect() as conn:
        if not conn.execute("SELECT 1 FROM resource WHERE id=?", (resource_id,)).fetchone():
            raise ValueError("File not found")
        if course_id is None:  # a file that belongs to a course puts its topics there
            row = conn.execute("SELECT course_id FROM course_resource WHERE resource_id=?", (resource_id,)).fetchone()
            course_id = row["course_id"] if row else None
        # "Introduction" in two courses is two topics; only a topic with no course can be claimed
        known = {norm_topic_name(r["title"]): r["id"] for r in conn.execute(
            "SELECT id, title FROM topic WHERE course_id IS NULL OR course_id IS ? ORDER BY course_id IS NOT NULL", (course_id,))}
        parent: int | None = None
        for e in entries:
            title = str(e.get("title") or "").strip()[:200]
            if not title:
                continue
            key = norm_topic_name(title)
            topic_id = known.get(key)
            if topic_id is None:
                topic_id = conn.execute("INSERT INTO topic (title, kind, course_id) VALUES (?, 'school', ?)", (title, course_id)).lastrowid
                known[key] = topic_id
                added += 1
            else:
                conn.execute("UPDATE topic SET status='active' WHERE id=? AND status IN ('archived','deleted')", (topic_id,))
                conn.execute("UPDATE topic SET course_id=? WHERE id=? AND course_id IS NULL", (course_id, topic_id))
                reused += 1
            conn.execute("INSERT OR REPLACE INTO topic_source (topic_id, resource_id, page_from, page_to) VALUES (?,?,?,?)",
                         (topic_id, resource_id, int(e["page_from"]), int(e["page_to"])))
            conn.execute("INSERT OR IGNORE INTO topic_resource (topic_id, resource_id) VALUES (?,?)", (topic_id, resource_id))
            if int(e.get("level") or 0) == 0:
                parent = topic_id
            elif parent and parent != topic_id:
                # parents always come first in a contents list; skip a link that would loop back
                loops = conn.execute("SELECT 1 FROM topic_link WHERE parent_id=? AND child_id=?", (topic_id, parent)).fetchone()
                if not loops:
                    conn.execute("INSERT OR IGNORE INTO topic_link (parent_id, child_id) VALUES (?,?)", (parent, topic_id))
        conn.commit()
    return {"added": added, "reused": reused}
