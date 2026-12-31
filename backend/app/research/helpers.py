"""Prompts and links for research, and reading an AI's answer back onto the board."""
from __future__ import annotations

import re
import tomllib
from pathlib import Path
from typing import Any

from . import service

_CONFIG = Path(__file__).resolve().parents[3] / "config" / "research.toml"
_LINE = re.compile(r"^[\s>*\-\d.)]*\**(SOURCE|FINDING)\**\s*:\**\s*(.+)$", re.IGNORECASE)
_URL = re.compile(r"https?://[^\s|<>()\[\]\"']+")


def settings() -> dict[str, Any]:
    return tomllib.loads(_CONFIG.read_text(encoding="utf-8"))


def helpers() -> dict[str, Any]:
    cfg = settings()
    prompts = [{"label": p["label"], "text": p["text"] + (f"\n\n{cfg['reply_format']}" if p["reply"] else "")} for p in cfg["prompts"]]
    return {"prompts": prompts, "searches": cfg["searches"], "guides": cfg["guides"]}


def parse_answer(text: str) -> dict[str, list[dict[str, Any]]]:
    """SOURCE and FINDING lines; with no SOURCE lines, any links in the text."""
    sources: list[dict[str, Any]] = []
    findings: list[dict[str, Any]] = []
    for line in text.splitlines():
        match = _LINE.match(line)
        if not match:
            continue
        parts = [p.strip().strip("*") for p in match.group(2).split("|")]
        if not parts[0]:
            continue
        if match.group(1).upper() == "SOURCE":
            values = dict(zip(("title", "authors", "year", "venue", "url"), parts))
            link = _URL.search(values.get("url", ""))
            sources.append({**values, "url": link.group(0) if link else ""})
        else:
            number = re.search(r"\d+", parts[1]) if len(parts) > 1 else None
            findings.append({"text": parts[0], "source": int(number.group(0)) if number else None})
    if not sources:
        sources = [{"title": url, "url": url} for url in dict.fromkeys(u.rstrip(".,;:") for u in _URL.findall(text))]
    return {"sources": sources, "findings": findings}


def add_answer(topic_id: int, text: str) -> dict[str, int]:
    """Everything from an AI arrives unchecked, so it stays out of the export until you confirm it."""
    found = parse_answer(text)
    if not found["sources"] and not found["findings"]:
        raise ValueError("I found no SOURCE lines, FINDING lines or links in that answer")
    board = service.get_board(topic_id)
    by_url = {s["url"]: s["id"] for s in board["sources"] if s["url"]}
    by_title = {s["title"].lower(): s["id"] for s in board["sources"]}
    ids: list[int] = []
    added = 0
    for source in found["sources"]:
        known = by_url.get(source.get("url")) or by_title.get(source["title"].lower())
        if known is None:
            known = service.add_source(topic_id, source, unchecked=True)
            added += 1
        ids.append(known)
    have = {f["text"] for f in board["findings"]}
    fresh = [f for f in found["findings"] if f["text"] not in have]
    for finding in fresh:
        number = finding["source"]
        service.add_finding(topic_id, finding["text"], ids[number - 1] if number and 0 < number <= len(ids) else None)
    return {"sources": added, "findings": len(fresh)}
