"""Save reviewed topics, and undo a saved import."""
from __future__ import annotations

import json
from typing import Any

from ..db import connect
from .parser import norm_topic_name, raw_hash

SOURCE_LABEL = "from AI, unchecked"
_TOPIC_TABLES = ("topic_note", "topic_question", "topic_link_ref", "topic_research_item", "attempt", "explanation", "topic_resource")


def _ensure_topic(conn, title: str, kind: str, level: str | None) -> tuple[int, bool]:
    norm = norm_topic_name(title)
    rows = conn.execute("SELECT id, title FROM topic").fetchall()
    for r in rows:
        if norm_topic_name(r["title"]) == norm:
            tid = int(r["id"])
            conn.execute("UPDATE topic SET status='active' WHERE id=? AND status IN ('archived','deleted')", (tid,))
            if level:
                conn.execute("UPDATE topic SET level=COALESCE(NULLIF(level,''), ?) WHERE id=?", (level, tid))
            return tid, False
    cur = conn.execute("INSERT INTO topic (title, kind, course_id, level) VALUES (?, ?, NULL, ?)", (title.strip(), kind, level))
    return int(cur.lastrowid), True


def _ensure_parent_link(conn, parent_title: str, child_id: int, created: dict[str, list]) -> None:
    norm = norm_topic_name(parent_title)
    rows = conn.execute("SELECT id, title FROM topic").fetchall()
    parent_id = None
    for r in rows:
        if norm_topic_name(r["title"]) == norm:
            parent_id = int(r["id"])
            break
    if parent_id is None:
        cur = conn.execute("INSERT INTO topic (title, kind, course_id) VALUES (?, 'school', NULL)", (parent_title.strip(),))
        parent_id = int(cur.lastrowid)
        created["topics"].append(parent_id)
    if parent_id == child_id:
        return
    exists = conn.execute("SELECT 1 FROM topic_link WHERE parent_id=? AND child_id=?", (parent_id, child_id)).fetchone()
    if exists:
        return
    stack = [child_id]
    seen = set()
    cycle = False
    while stack:
        cur = stack.pop()
        if cur == parent_id:
            cycle = True
            break
        if cur in seen:
            continue
        seen.add(cur)
        for row in conn.execute("SELECT child_id FROM topic_link WHERE parent_id=?", (cur,)).fetchall():
            stack.append(int(row["child_id"]))
    if not cycle:
        conn.execute("INSERT INTO topic_link (parent_id, child_id) VALUES (?, ?)", (parent_id, child_id))
        created["links"].append([parent_id, child_id])


def _insert_note(conn, topic_id: int, text: str, batch_id: int) -> bool:
    text = (text or "").strip()
    if not text:
        return False
    exists = conn.execute("SELECT 1 FROM topic_note WHERE topic_id=? AND lower(text)=lower(?)", (topic_id, text)).fetchone()
    if exists:
        return False
    conn.execute("INSERT INTO topic_note (topic_id, text, source_label, import_batch_id) VALUES (?,?,?,?)", (topic_id, text, SOURCE_LABEL, batch_id))
    return True


def _insert_link(conn, topic_id: int, url: str, why: str, batch_id: int) -> bool:
    url = (url or "").strip()
    if not url:
        return False
    exists = conn.execute("SELECT 1 FROM topic_link_ref WHERE topic_id=? AND lower(url)=lower(?)", (topic_id, url)).fetchone()
    if exists:
        return False
    conn.execute("INSERT INTO topic_link_ref (topic_id, url, why, source_label, import_batch_id) VALUES (?,?,?,?,?)", (topic_id, url, (why or "").strip(), SOURCE_LABEL, batch_id))
    return True


def _insert_question(conn, topic_id: int, q: str, a: str, batch_id: int) -> bool:
    q = (q or "").strip()
    if not q:
        return False
    exists = conn.execute("SELECT 1 FROM topic_question WHERE topic_id=? AND lower(question)=lower(?) AND lower(answer)=lower(?)", (topic_id, q, (a or "").strip())).fetchone()
    if exists:
        return False
    conn.execute("INSERT INTO topic_question (topic_id, question, answer, source_label, import_batch_id) VALUES (?,?,?,?,?)", (topic_id, q, (a or "").strip(), SOURCE_LABEL, batch_id))
    return True


def _insert_research(conn, topic_id: int, item: dict[str, Any], batch_id: int) -> bool:
    question = (item.get("question") or "").strip()
    finding = (item.get("finding") or "").strip()
    source = (item.get("source") or "").strip()
    if not (question or finding or source):
        return False
    exists = conn.execute("SELECT 1 FROM topic_research_item WHERE topic_id=? AND lower(question)=lower(?) AND lower(finding)=lower(?) AND lower(source_text)=lower(?)", (topic_id, question, finding, source)).fetchone()
    if exists:
        return False
    conn.execute("INSERT INTO topic_research_item (topic_id, question, finding, source_text, source_label, import_batch_id) VALUES (?,?,?,?,?,?)", (topic_id, question, finding, source, SOURCE_LABEL, batch_id))
    return True


def apply_import(*, text: str, topics: list[dict[str, Any]], source_ai: str = "", use_type: str = "study", scope: str = "", topic_focus: str = "", prompt_text: str = "", force: bool = False) -> dict[str, Any]:
    raw = text or ""
    rh = raw_hash(raw)
    with connect() as conn:
        prev = conn.execute("SELECT id FROM import_batch WHERE raw_hash=? AND undone_at IS NULL", (rh,)).fetchone()
        if prev and not force:
            return {"status": "duplicate", "batch_id": int(prev["id"]), "added_topics": 0, "updated_topics": 0, "counts": {}}
        cur = conn.execute(
            """INSERT INTO import_batch (source_ai,use_type,scope,topic_focus,prompt_text,raw_text,raw_hash,status)
               VALUES (?,?,?,?,?,?,?, 'applied')""",
            (source_ai, use_type, scope, topic_focus, prompt_text, raw, rh),
        )
        batch_id = int(cur.lastrowid)
        added = updated = 0
        made: dict[str, list] = {"topics": [], "links": []}
        counts = {"notes": 0, "links": 0, "questions": 0, "research": 0}
        for t in topics:
            if not t.get("include", True):
                continue
            name = (t.get("merge_into") or t.get("name") or "").strip()
            if not name:
                continue
            kind = "research" if use_type == "research" or (use_type == "both" and t.get("research") and not t.get("notes")) else "school"
            topic_id, created = _ensure_topic(conn, name, kind, (t.get("level") or None))
            if created:
                made["topics"].append(topic_id)
            added += 1 if created else 0
            updated += 0 if created else 1
            for pval in t.get("parents") or []:
                if str(pval).strip():
                    _ensure_parent_link(conn, str(pval), topic_id, made)
            summary = (t.get("summary") or "").strip()
            if summary and _insert_note(conn, topic_id, f"Summary: {summary}", batch_id):
                counts["notes"] += 1
            for n in t.get("notes") or []:
                if _insert_note(conn, topic_id, str(n), batch_id):
                    counts["notes"] += 1
            for l in t.get("links") or []:
                if _insert_link(conn, topic_id, str(l.get("url") or ""), str(l.get("why") or ""), batch_id):
                    counts["links"] += 1
            for q in t.get("questions") or []:
                if _insert_question(conn, topic_id, str(q.get("question") or ""), str(q.get("answer") or ""), batch_id):
                    counts["questions"] += 1
            for r in t.get("research") or []:
                if _insert_research(conn, topic_id, r, batch_id):
                    counts["research"] += 1
        conn.execute("UPDATE import_batch SET created_json=? WHERE id=?", (json.dumps(made), batch_id))
        conn.commit()
        return {"status": "applied", "batch_id": batch_id, "added_topics": added, "updated_topics": updated, "counts": counts}


def undo_import(batch_id: int) -> dict[str, Any]:
    with connect() as conn:
        row = conn.execute("SELECT id, undone_at, created_json FROM import_batch WHERE id=?", (batch_id,)).fetchone()
        if not row:
            raise ValueError("Import batch not found")
        if row["undone_at"]:
            return {"status": "already_undone", "batch_id": batch_id}
        conn.execute("DELETE FROM topic_note WHERE import_batch_id=?", (batch_id,))
        conn.execute("DELETE FROM topic_link_ref WHERE import_batch_id=?", (batch_id,))
        conn.execute("DELETE FROM topic_question WHERE import_batch_id=?", (batch_id,))
        conn.execute("DELETE FROM topic_research_item WHERE import_batch_id=?", (batch_id,))
        made = json.loads(row["created_json"] or "{}")
        for parent_id, child_id in made.get("links", []):
            conn.execute("DELETE FROM topic_link WHERE parent_id=? AND child_id=?", (parent_id, child_id))
        for topic_id in made.get("topics", []):
            # keep a topic you have used or added to since the import
            used = any(conn.execute(f"SELECT 1 FROM {table} WHERE topic_id=?", (topic_id,)).fetchone() for table in _TOPIC_TABLES)
            if not used:
                conn.execute("DELETE FROM topic WHERE id=?", (topic_id,))
        conn.execute("UPDATE import_batch SET undone_at=datetime('now'), status='undone' WHERE id=?", (batch_id,))
        conn.commit()
        return {"status": "undone", "batch_id": batch_id}


def latest_imports(limit: int = 10) -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute("SELECT id, source_ai, use_type, scope, status, created_at, undone_at FROM import_batch ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in rows]
