"""Find the passages that match a topic."""
from __future__ import annotations

import re
from typing import Any

from ..db import connect

_STOP = {"the", "and", "for", "with", "types", "type", "of", "to", "in", "on", "an", "how", "intro", "introduction"}


def passages_for_topic(topic_id: int, course_id: int | None, title: str, limit: int = 6) -> list[dict[str, Any]]:
    """Passages matching the topic name. Linked files first; else the whole library, marked linked=False."""
    own = _own_pages(topic_id, title, limit)
    if own:
        return own
    words = [w for w in re.findall(r"[a-z0-9]+", title.lower()) if len(w) > 1 and w not in _STOP]
    if not words:
        return []
    need = 2 if len(words) > 1 else 1
    with connect() as conn:
        ids = {int(r[0]) for r in conn.execute(
            "SELECT resource_id FROM topic_resource WHERE topic_id=? UNION SELECT resource_id FROM course_resource WHERE course_id=?",
            (topic_id, course_id),
        )}
        sql = """SELECT CAST(f.resource_id AS INTEGER) AS resource_id, r.title, f.page_or_section, f.text
                 FROM resource_fts f JOIN resource r ON r.id = CAST(f.resource_id AS INTEGER)
                 WHERE resource_fts MATCH ? AND COALESCE(r.status,'active') NOT IN ('archived','removed')"""
        query = "text : (" + " OR ".join(f'"{w}"' for w in words) + ")"

        def pick(restrict: set[int] | None) -> list[dict[str, Any]]:
            where = "" if restrict is None else f" AND r.id IN ({','.join('?' * len(restrict))})"
            out = []
            for row in conn.execute(sql + where + " ORDER BY rank LIMIT 200", (query, *sorted(restrict or []))):
                text = row["text"].lower()
                if sum(1 for w in words if re.search(rf"\b{w}", text)) >= need:
                    out.append({**dict(row), "linked": restrict is not None})
                if len(out) >= limit:
                    break
            return out

        return (pick(ids) if ids else []) or pick(None)


def _own_pages(topic_id: int, title: str, limit: int) -> list[dict[str, Any]]:
    """Passages from the pages this topic was read from, starting at its heading."""
    with connect() as conn:
        rows = conn.execute(
            """SELECT s.resource_id, r.title, c.page_or_section, c.text, s.page_from, s.page_to
               FROM topic_source s JOIN resource r ON r.id = s.resource_id
               JOIN resource_chunk c ON c.resource_id = s.resource_id
               WHERE s.topic_id=? AND COALESCE(r.status,'active') NOT IN ('archived','removed')
               ORDER BY c.chunk_index""",
            (topic_id,),
        ).fetchall()
    found = []
    for row in rows:
        page = re.match(r"Page (\d+)", row["page_or_section"] or "")
        if page and row["page_from"] <= int(page.group(1)) <= row["page_to"]:
            found.append({"resource_id": row["resource_id"], "title": row["title"], "page_or_section": row["page_or_section"], "text": row["text"], "linked": True})
    key = " ".join(title.lower().split())
    start = next((i for i, p in enumerate(found) if key in " ".join(p["text"].lower().split())), 0)
    return found[start:start + limit]


def topic_pages(topic_id: int) -> list[dict[str, Any]]:
    """The files and page ranges a topic was read from."""
    with connect() as conn:
        rows = conn.execute(
            """SELECT r.title, r.path_or_url AS path, s.page_from, s.page_to FROM topic_source s JOIN resource r ON r.id = s.resource_id
               WHERE s.topic_id=? AND COALESCE(r.status,'active') NOT IN ('archived','removed') ORDER BY r.id""",
            (topic_id,),
        ).fetchall()
    return [dict(r) for r in rows]
