from __future__ import annotations

import json
from typing import Any

from ..db import connect
from ..models.service import generate, get_provider_status
from .parser import build_prompt, norm_topic_name, parse_sorted_text, raw_hash

SOURCE_LABEL = "from AI, unchecked"


def prompt_payload(*, ai: str, use: str, scope: str, topic: str = "", include_existing: bool = False) -> dict[str, Any]:
    existing: list[str] = []
    if include_existing:
        with connect() as conn:
            rows = conn.execute("SELECT title FROM topic ORDER BY title COLLATE NOCASE").fetchall()
            existing = [r["title"] for r in rows]
    prompt = build_prompt(ai=ai, use=use, scope=scope, topic=topic, include_existing=include_existing, existing_topics=existing)
    return {"prompt": prompt, "existing_topics_count": len(existing)}


def _get_existing_topics() -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute("SELECT id, title, kind, level, course_id FROM topic ORDER BY title COLLATE NOCASE").fetchall()
        return [dict(r) for r in rows]


def _has_sorted_markers(text: str) -> bool:
    t = (text or "").upper()
    return "## TOPIC:" in t or "### END TOPIC" in t


def _chunk_text(text: str, max_chars: int = 12000) -> list[str]:
    raw = (text or "").strip()
    if not raw:
        return []
    parts: list[str] = []
    start = 0
    while start < len(raw):
        end = min(len(raw), start + max_chars)
        split = raw.rfind("\n\n", start + 2000, end)
        if split == -1:
            split = raw.rfind("\n", start + 2000, end)
        if split == -1 or end == len(raw):
            split = end
        parts.append(raw[start:split].strip())
        start = split
    return [p for p in parts if p]


def _merge_topic(base: dict[str, Any], extra: dict[str, Any]) -> None:
    for k in ("notes", "parents"):
        seen = {norm_topic_name(x) if k == "parents" else str(x).strip().lower() for x in base.get(k, [])}
        for item in extra.get(k, []) or []:
            key = norm_topic_name(item) if k == "parents" else str(item).strip().lower()
            if key and key not in seen:
                base.setdefault(k, []).append(item)
                seen.add(key)
    for k in ("links", "questions", "research"):
        seen = {json.dumps(item, sort_keys=True, ensure_ascii=False).lower() for item in base.get(k, []) or []}
        for item in extra.get(k, []) or []:
            key = json.dumps(item, sort_keys=True, ensure_ascii=False).lower()
            if key not in seen:
                base.setdefault(k, []).append(item)
                seen.add(key)
    if not base.get("summary") and extra.get("summary"):
        base["summary"] = extra["summary"]
    if (base.get("level") or "developing") == "developing" and extra.get("level"):
        base["level"] = extra["level"]


def _parse_raw_with_model(text: str, *, use: str) -> dict[str, Any]:
    status = get_provider_status()
    if status.get("provider") == "fake":
        raise ValueError("Raw conversation import needs a real model. Set a model in config/models.toml (and turn local_only off for online providers), or paste a sorted reply made with the prompt.")
    chunks = _chunk_text(text)
    merged: dict[str, dict[str, Any]] = {}
    warnings: list[str] = []
    for i, chunk in enumerate(chunks, start=1):
        prompt = (
            "Extract study/research topics from the conversation text below. Return JSON only with key 'topics' (list). "
            "Each topic: {name, parents[list], level(beginner|developing|confident), summary, notes[list], "
            "links[list of {url,why}], questions[list of {question,answer}], research[list of {question,finding,source}], next[list]}. "
            "Do not invent facts or links. Keep source meaning. Use plain text. "
            f"Use type: {use}. Chunk {i}/{len(chunks)}.\n\nTEXT:\n{chunk}"
        )
        out = generate("import_extract", {"text": prompt})
        topics = out.get("topics") or []
        for t in topics:
            name = str(t.get("name") or "").strip()
            if not name:
                continue
            item = {
                "name": name,
                "norm": norm_topic_name(name),
                "parents": [str(x).strip() for x in (t.get("parents") or []) if str(x).strip()],
                "level": str(t.get("level") or "developing").strip().lower(),
                "summary": str(t.get("summary") or "").strip(),
                "notes": [str(x).strip() for x in (t.get("notes") or []) if str(x).strip()] + [f"Next: {str(x).strip()}" for x in (t.get("next") or []) if str(x).strip()],
                "links": [{"url": str(l.get("url") or "").strip(), "why": str(l.get("why") or "").strip()} for l in (t.get("links") or []) if str((l or {}).get("url") or "").strip()],
                "questions": [{"question": str(q.get("question") or "").strip(), "answer": str(q.get("answer") or "").strip()} for q in (t.get("questions") or []) if str((q or {}).get("question") or "").strip()],
                "research": [{"question": str(r.get("question") or "").strip(), "finding": str(r.get("finding") or "").strip(), "source": str(r.get("source") or "").strip()} for r in (t.get("research") or []) if str((r or {}).get("finding") or (r or {}).get("question") or "").strip()],
                "cut_off": False,
            }
            key = item["norm"]
            if key in merged:
                _merge_topic(merged[key], item)
            else:
                merged[key] = item
    return {"topics": list(merged.values()), "warnings": warnings, "format": "raw_model", "chunks": len(chunks)}


def analyze_text(*, text: str, use: str = "study") -> dict[str, Any]:
    raw = text or ""
    if not raw.strip():
        raise ValueError("Paste some text or load a file first.")
    if len(raw) > 500000:
        raise ValueError("This text is over 500,000 characters. Split it into parts and import them.")
    existing = _get_existing_topics()
    existing_by_norm = {norm_topic_name(t["title"]): t for t in existing}

    if _has_sorted_markers(raw):
        parsed = parse_sorted_text(raw)
    else:
        parsed = _parse_raw_with_model(raw, use=use)

    topics_out = []
    for t in parsed["topics"]:
        norm = t.get("norm") or norm_topic_name(t.get("name", ""))
        match = existing_by_norm.get(norm)
        near = None
        if not match:
            for et in existing:
                en = norm_topic_name(et["title"])
                if en and norm and (en.startswith(norm) or norm.startswith(en) or en in norm or norm in en) and en != norm:
                    near = {"id": et["id"], "title": et["title"]}
                    break
        topics_out.append({
            **t,
            "norm": norm,
            "action": "update" if match else ("duplicate" if near else "new"),
            "existing_topic_id": match["id"] if match else None,
            "existing_title": match["title"] if match else (near["title"] if near else None),
            "near_match_id": near["id"] if near else None,
            "include": True,
            "merge_into": match["title"] if match else (near["title"] if near else t.get("name", "")),
        })

    rh = raw_hash(raw)
    with connect() as conn:
        prev = conn.execute("SELECT id, created_at, undone_at FROM import_batch WHERE raw_hash=? ORDER BY id DESC LIMIT 1", (rh,)).fetchone()
    duplicate_import = dict(prev) if prev and not prev["undone_at"] else None

    return {
        "format": parsed.get("format"),
        "warnings": parsed.get("warnings", []),
        "chunks": parsed.get("chunks", 1),
        "topics": topics_out,
        "duplicate_import": duplicate_import,
        "raw_hash": rh,
        "existing_topics": [{"id": t["id"], "title": t["title"]} for t in existing],
    }


def _ensure_topic(conn, title: str, kind: str, level: str | None) -> tuple[int, bool]:
    norm = norm_topic_name(title)
    rows = conn.execute("SELECT id, title FROM topic").fetchall()
    for r in rows:
        if norm_topic_name(r["title"]) == norm:
            tid = int(r["id"])
            if level:
                conn.execute("UPDATE topic SET level=COALESCE(NULLIF(level,''), ?) WHERE id=?", (level, tid))
            return tid, False
    cur = conn.execute("INSERT INTO topic (title, kind, course_id, level) VALUES (?, ?, NULL, ?)", (title.strip(), kind, level))
    return int(cur.lastrowid), True


def _ensure_parent_link(conn, parent_title: str, child_id: int) -> None:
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
        counts = {"notes": 0, "links": 0, "questions": 0, "research": 0}
        for t in topics:
            if not t.get("include", True):
                continue
            name = (t.get("merge_into") or t.get("name") or "").strip()
            if not name:
                continue
            kind = "research" if use_type == "research" or t.get("research") else "school"
            if use_type == "both":
                kind = "research" if t.get("research") and not t.get("notes") else "school"
            topic_id, created = _ensure_topic(conn, name, kind, (t.get("level") or None))
            added += 1 if created else 0
            updated += 0 if created else 1
            for pval in t.get("parents") or []:
                if str(pval).strip():
                    _ensure_parent_link(conn, str(pval), topic_id)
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
        conn.commit()
        return {"status": "applied", "batch_id": batch_id, "added_topics": added, "updated_topics": updated, "counts": counts}


def undo_import(batch_id: int) -> dict[str, Any]:
    with connect() as conn:
        row = conn.execute("SELECT id, undone_at FROM import_batch WHERE id=?", (batch_id,)).fetchone()
        if not row:
            raise ValueError("Import batch not found")
        if row["undone_at"]:
            return {"status": "already_undone", "batch_id": batch_id}
        conn.execute("DELETE FROM topic_note WHERE import_batch_id=?", (batch_id,))
        conn.execute("DELETE FROM topic_link_ref WHERE import_batch_id=?", (batch_id,))
        conn.execute("DELETE FROM topic_question WHERE import_batch_id=?", (batch_id,))
        conn.execute("DELETE FROM topic_research_item WHERE import_batch_id=?", (batch_id,))
        conn.execute("UPDATE import_batch SET undone_at=datetime('now'), status='undone' WHERE id=?", (batch_id,))
        conn.commit()
        return {"status": "undone", "batch_id": batch_id}


def latest_imports(limit: int = 10) -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute("SELECT id, source_ai, use_type, scope, status, created_at, undone_at FROM import_batch ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in rows]
