"""Find anything you have put into Alverri, by asking each module's own search."""
from __future__ import annotations

import re
import sqlite3
import tomllib
from urllib.parse import quote
from pathlib import Path
from typing import Any

from fastapi import APIRouter

from .imports import content
from .library import service as library
from .notes import service as notes
from .research import service as research
from .textmatch import snippet
from .tree import service as tree
from .webstudy import service as web

router = APIRouter(prefix="/api/find", tags=["find"])
CONFIG = Path(__file__).resolve().parents[2] / "config" / "find.toml"


def _config() -> dict[str, Any]:
    return tomllib.loads(CONFIG.read_text(encoding="utf-8"))


def words(query: str, filler: list[str]) -> list[str]:
    found = re.findall(r"[a-z0-9+#]+", query.lower())
    kept = [w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in found if len(w) > 2 and w not in filler]
    return list(dict.fromkeys(kept))[:6]


def _search(wanted: list[str], every: bool, cfg: dict[str, Any]) -> list[dict[str, Any]]:
    limit, size = cfg["per_kind"], cfg["snippet_chars"]
    topics = [t for t in tree.get_tree()["topics"] if t["status"] not in ("archived", "deleted")]
    names = {t["id"]: t["title"] for t in topics}
    test = all if every else any
    hits = sorted((t for t in topics if test(w in t["title"].lower() for w in wanted)),
                  key=lambda t: (-sum(w in t["title"].lower() for w in wanted), len(t["title"])))
    out = [{"kind": "Topic", "title": t["title"], "text": t.get("course_title") or t["kind"], "to": f"/study?topicId={t['id']}"} for t in hits[:limit]]

    def add(kind: str, rows: list[dict[str, Any]], to) -> None:
        for r in rows:
            if r["topic_id"] in names:
                out.append({"kind": kind, "title": r["title"] or names[r["topic_id"]], "text": snippet(r["text"], wanted, size), "to": to(r)})

    add("Saved answer", notes.search(wanted, every, limit), lambda r: f"/study?topicId={r['topic_id']}&tab=Saved+answers")
    add("Note", content.search(wanted, every, limit), lambda r: f"/study?topicId={r['topic_id']}")
    add("Lesson", web.search(wanted, every, limit), lambda r: f"/study?topicId={r['topic_id']}&tab=Lessons")
    add("Research", research.search(wanted, every, limit), lambda r: f"/research?topicId={r['topic_id']}&{r['item']}={r['id']}&q={'+'.join(map(quote, wanted))}")
    try:  # your files have their own full-text index
        for f in library.search((" AND " if every else " OR ").join(f'"{w}"' for w in wanted), limit=limit):
            page = f.get("page_or_section") or ""
            out.append({"kind": "File", "title": f"{f['title']}{f' · {page}' if page else ''}",
                        "text": snippet(f.get("snippet", ""), wanted, size), "href": f"/api/library/resources/{f['resource_id']}/open"})
    except sqlite3.OperationalError:
        pass  # a word the file index cannot read
    return out


def search(query: str) -> dict[str, Any]:
    cfg = _config()
    wanted = words(query, cfg["filler"])
    if not wanted:
        return {"words": [], "results": []}
    found = _search(wanted, True, cfg)
    if not found and len(wanted) > 1:
        found = _search(wanted, False, cfg)
    return {"words": wanted, "results": found}


@router.get("")
def find(q: str = "") -> dict[str, Any]:
    return search(q[:300])
