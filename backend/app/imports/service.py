from __future__ import annotations

import json
import re
from difflib import SequenceMatcher
from typing import Any

from ..db import connect
from ..models.service import generate, get_provider_status
from .parser import build_prompt, has_topic_blocks, norm_topic_name, parse_sorted_text, raw_hash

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


def _is_near(a: str, b: str) -> bool:
    """Close enough to ask the user about: similar spelling, or all words of one inside the other."""
    wa, wb = set(a.split()), set(b.split())
    return bool(wa and wb) and (wa <= wb or wb <= wa or SequenceMatcher(None, a, b).ratio() >= 0.86)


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

    if has_topic_blocks(raw):
        parsed = parse_sorted_text(raw)
        merged: dict[str, dict[str, Any]] = {}
        for t in parsed["topics"]:  # the same topic can arrive in several parts
            if t["norm"] in merged:
                _merge_topic(merged[t["norm"]], t)
                merged[t["norm"]]["cut_off"] = t["cut_off"]
            else:
                merged[t["norm"]] = t
        parsed["topics"] = list(merged.values())
    else:
        lines = [line.strip() for line in raw.splitlines() if line.strip()]
        if sum(bool(re.match(r"\d+[.)]\s", line)) for line in lines) > len(lines) / 2:
            raise ValueError("This looks like only the list of topic names. In your AI chat, type continue, then paste the full replies here.")
        parsed = _parse_raw_with_model(raw, use=use)

    topics_out = []
    for t in parsed["topics"]:
        norm = t.get("norm") or norm_topic_name(t.get("name", ""))
        match = existing_by_norm.get(norm)
        near = None
        if not match:
            for et in existing:
                en = norm_topic_name(et["title"])
                if _is_near(en, norm):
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
            "merge_into": match["title"] if match else t.get("name", ""),  # near matches are never merged for you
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
