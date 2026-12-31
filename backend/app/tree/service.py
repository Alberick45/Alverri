from __future__ import annotations

import sqlite3
from typing import Any

from ..db import connect
from ..planner.config import load_learner_config
from ..quiz import service as quiz_service


def _row(r: sqlite3.Row | None) -> dict[str, Any] | None:
    return dict(r) if r else None


def list_courses(include_hidden: bool = False) -> list[dict[str, Any]]:
    with connect() as conn:
        q = "SELECT id, title, credits, COALESCE(status,'active') AS status FROM course"
        if not include_hidden:
            q += " WHERE COALESCE(status,'active') NOT IN ('archived','deleted','research')"
        q += " ORDER BY title COLLATE NOCASE"
        rows = conn.execute(q).fetchall()
        return [dict(r) for r in rows]


def create_course(title: str, credits: float = 0) -> dict[str, Any]:
    title = title.strip()
    if not title:
        raise ValueError("Course title is required")
    with connect() as conn:
        cur = conn.execute("INSERT INTO course (title, credits, status) VALUES (?, ?, 'active')", (title, credits))
        conn.commit()
        row = conn.execute("SELECT id, title, credits, COALESCE(status,'active') AS status FROM course WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)


def list_topics_by_course() -> dict[int, int]:
    """How many topics each course holds."""
    with connect() as conn:
        return {r["course_id"]: r["n"] for r in conn.execute("SELECT course_id, COUNT(*) AS n FROM topic WHERE course_id IS NOT NULL GROUP BY course_id")}


def uncoursed_topics() -> list[dict[str, Any]]:
    with connect() as conn:
        return [dict(r) for r in conn.execute("SELECT id, title, kind FROM topic WHERE course_id IS NULL AND status NOT IN ('archived','deleted')")]


def place_topic(topic_id: int, course_id: int | None, kind: str) -> None:
    with connect() as conn:
        conn.execute("UPDATE topic SET course_id=?, kind=? WHERE id=?", (course_id, kind, topic_id))
        conn.commit()


def set_course_credits(course_id: int, credits: float) -> None:
    with connect() as conn:
        conn.execute("UPDATE course SET credits=? WHERE id=?", (max(0.0, min(30.0, credits)), course_id))
        conn.commit()


def set_course_status(course_id: int, status: str) -> dict[str, Any]:
    allowed = {"active", "done", "archived", "deleted", "research"}
    if status not in allowed:
        raise ValueError("Invalid status")
    with connect() as conn:
        row = conn.execute("SELECT id FROM course WHERE id=?", (course_id,)).fetchone()
        if not row:
            raise ValueError("Course not found")
        conn.execute("UPDATE course SET status=? WHERE id=?", (status, course_id))
        conn.commit()
        out = conn.execute("SELECT id, title, credits, COALESCE(status,'active') AS status FROM course WHERE id=?", (course_id,)).fetchone()
        return dict(out)


def list_topics() -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute(
            """
            SELECT t.id, t.title, CASE WHEN c.status='research' THEN 'research' ELSE t.kind END AS kind, CASE WHEN c.status='research' THEN NULL ELSE t.course_id END AS course_id, CASE WHEN c.status='research' THEN NULL ELSE c.title END AS course_title, CASE WHEN c.status='research' THEN 'active' ELSE COALESCE(c.status,'active') END AS course_status
            FROM topic t LEFT JOIN course c ON c.id = t.course_id
            ORDER BY t.title COLLATE NOCASE
            """
        ).fetchall()
        return [dict(r) for r in rows]


def create_topic(title: str, kind: str, course_id: int | None = None) -> dict[str, Any]:
    title = title.strip()
    if not title:
        raise ValueError("Topic title is required")
    if kind not in ("school", "personal", "research"):
        raise ValueError("Kind must be school, personal, or research")
    with connect() as conn:
        if course_id is not None:
            exists = conn.execute("SELECT 1 FROM course WHERE id = ?", (course_id,)).fetchone()
            if not exists:
                raise ValueError("Course not found")
        cur = conn.execute(
            "INSERT INTO topic (title, kind, course_id) VALUES (?, ?, ?)",
            (title, kind, course_id),
        )
        conn.commit()
        row = conn.execute(
            """SELECT t.id, t.title, t.kind, t.course_id, c.title AS course_title
               FROM topic t LEFT JOIN course c ON c.id = t.course_id WHERE t.id = ?""",
            (cur.lastrowid,),
        ).fetchone()
        return dict(row)


def _topic_exists(conn: sqlite3.Connection, topic_id: int) -> bool:
    return conn.execute("SELECT 1 FROM topic WHERE id = ?", (topic_id,)).fetchone() is not None


def _creates_cycle(conn: sqlite3.Connection, parent_id: int, child_id: int) -> bool:
    # Adding edge parent_id -> child_id creates a cycle if parent_id is reachable from child_id.
    seen: set[int] = set()
    stack = [child_id]
    while stack:
        cur = stack.pop()
        if cur == parent_id:
            return True
        if cur in seen:
            continue
        seen.add(cur)
        rows = conn.execute("SELECT child_id FROM topic_link WHERE parent_id = ?", (cur,)).fetchall()
        stack.extend(r["child_id"] for r in rows)
    return False


def link_topics(parent_id: int, child_id: int) -> dict[str, Any]:
    if parent_id == child_id:
        raise ValueError("A topic cannot be its own parent")
    with connect() as conn:
        if not _topic_exists(conn, parent_id) or not _topic_exists(conn, child_id):
            raise ValueError("Parent or child topic not found")
        existing = conn.execute(
            "SELECT 1 FROM topic_link WHERE parent_id = ? AND child_id = ?",
            (parent_id, child_id),
        ).fetchone()
        if existing:
            return {"parent_id": parent_id, "child_id": child_id, "status": "already_linked"}
        if _creates_cycle(conn, parent_id, child_id):
            raise ValueError("This link would create a cycle")
        conn.execute("INSERT INTO topic_link (parent_id, child_id) VALUES (?, ?)", (parent_id, child_id))
        conn.commit()
        return {"parent_id": parent_id, "child_id": child_id, "status": "linked"}


def unlink_topics(parent_id: int, child_id: int) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM topic_link WHERE parent_id = ? AND child_id = ?", (parent_id, child_id))
        conn.commit()


def get_tree() -> dict[str, Any]:
    with connect() as conn:
        topics = [dict(r) for r in conn.execute(
            """SELECT t.id, t.title, CASE WHEN c.status='research' THEN 'research' ELSE t.kind END AS kind, CASE WHEN c.status='research' THEN NULL ELSE t.course_id END AS course_id, t.status, CASE WHEN c.status='research' THEN NULL ELSE c.title END AS course_title, CASE WHEN c.status='research' THEN 'active' ELSE COALESCE(c.status,'active') END AS course_status
               FROM topic t LEFT JOIN course c ON c.id = t.course_id
               WHERE COALESCE(c.status,'active') NOT IN ('archived','deleted')
               ORDER BY t.id"""
        ).fetchall()]
        links = [dict(r) for r in conn.execute("SELECT parent_id, child_id FROM topic_link").fetchall()]

    hidden = [t for t in topics if t["status"] in ("archived", "deleted")]
    progress = quiz_service.progress_map()
    solid_at = load_learner_config().advanced_above
    for t in topics:
        p = progress.get(t["id"])
        t["mastery"] = p["mastery"] if p else None
        if t["status"] == "done" or (p and p["mastery"] >= solid_at):
            t["stage"] = "solid"
        else:
            t["stage"] = "learning" if p else "not_started"
    by_id: dict[int, dict[str, Any]] = {t["id"]: {**t, "children_ids": [], "parent_ids": []} for t in topics if t["status"] not in ("archived", "deleted")}
    for link in links:
        p, c = link["parent_id"], link["child_id"]
        if p in by_id and c in by_id:
            by_id[p]["children_ids"].append(c)
            by_id[c]["parent_ids"].append(p)

    # stable order
    for t in by_id.values():
        t["children_ids"].sort()  # order added, which is book order for topics read from a file
        t["parent_ids"].sort()

    roots = [t for t in by_id.values() if not t["parent_ids"]]
    return {"topics": list(by_id.values()), "links": links, "roots": roots, "hidden": hidden}


def rename_topic(topic_id: int, title: str) -> dict[str, Any]:
    title = " ".join(title.split())
    if not title or len(title) > 200:
        raise ValueError("A topic needs a name of up to 200 characters")
    with connect() as conn:
        if not _topic_exists(conn, topic_id):
            raise ValueError("Topic not found")
        conn.execute("UPDATE topic SET title=? WHERE id=?", (title, topic_id))
        conn.commit()
    return {"id": topic_id, "title": title}


def set_topic_status(topic_id: int, status: str) -> dict[str, Any]:
    if status not in ("active", "done", "archived", "deleted"):
        raise ValueError("Invalid status")
    with connect() as conn:
        if not _topic_exists(conn, topic_id):
            raise ValueError("Topic not found")
        conn.execute("UPDATE topic SET status=? WHERE id=?", (status, topic_id))
        conn.commit()
    return {"id": topic_id, "status": status}
