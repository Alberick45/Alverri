"""Scan what the user asked for, suggest topics, and save only what was ticked."""
from __future__ import annotations

import tomllib
from pathlib import Path
from typing import Any

from ..imports import content
from ..research import service as research
from ..tree import service as tree
from . import reader, sorter

CONFIG = Path(__file__).resolve().parents[3] / "config" / "browser.toml"
UNSORTED = "Unsorted (browser)"


def _config() -> dict[str, Any]:
    return tomllib.loads(CONFIG.read_text(encoding="utf-8"))


def sources() -> dict[str, Any]:
    cfg = _config()
    return {"days": cfg["days"], "profiles": [{k: p[k] for k in ("id", "browser", "name")} for p in reader.profiles(cfg["browsers"])]}


def _topics() -> list[dict[str, Any]]:
    return [t for t in tree.list_topics() if t.get("course_status") not in ("archived", "deleted")]


def _review(items: list[dict[str, str]], cfg: dict[str, Any], into: str) -> dict[str, Any]:
    saved = set(content.link_urls()) | set(research.source_urls())
    kept, skipped = sorter.clean(items, cfg["skip"], saved)
    topics = _topics()
    wanted = [t for t in topics if into == "all" or t["kind"] == "research"]
    links = sorter.match(kept, wanted, set(cfg["skip"]["ignore"].split()), set(cfg["skip"]["weak"].split()), cfg["min_cover"])
    links.sort(key=lambda x: (x["level"] != "sure", "bookmark" not in x["kinds"]))
    return {
        "links": links, "read": len(items), "left": skipped,
        "topics": [{"id": t["id"], "title": t["title"], "group": "Research" if t["kind"] == "research" else t.get("course_title") or "Other topics"} for t in topics],
    }


def scan(profile_ids: list[str], days: int, use_history: bool, use_bookmarks: bool, into: str = "research") -> dict[str, Any]:
    cfg = _config()
    chosen = [p for p in reader.profiles(cfg["browsers"]) if p["id"] in profile_ids]
    if not chosen:
        raise ValueError("Choose a browser profile")
    items: list[dict[str, str]] = []
    if use_bookmarks:  # first, so a bookmark's name wins over the page title
        for profile in chosen:
            items += reader.bookmarks(profile["path"])
    for profile in chosen:
        if use_history:
            items += reader.history(profile["path"], days, cfg["max_history"])
    return _review(items, cfg, into)


def scan_takeout(data: bytes, into: str = "research") -> dict[str, Any]:
    cfg = _config()
    return _review(reader.takeout(data, cfg["max_history"]), cfg, into)


def save(items: list[dict[str, Any]]) -> dict[str, int]:
    """topic_id 0 means keep it, unsorted."""
    topics = {t["id"]: t for t in _topics()}
    cfg = _config()
    have = set(content.link_urls()) | set(research.source_urls())
    saved, unsorted = 0, None
    for item in items:
        url, topic_id = item["url"], item["topic_id"]
        if url in have or not sorter.allowed(url, cfg["skip"], bookmarked=True):
            continue
        if topic_id == 0:
            if unsorted is None:
                unsorted = next((t["id"] for t in topics.values() if t["title"] == UNSORTED), None) or tree.create_topic(UNSORTED, "research")["id"]
            topic_id = unsorted
        elif topic_id not in topics:
            continue
        title = item["title"].strip() or url
        if topic_id == unsorted or topics.get(topic_id, {}).get("kind") == "research":
            research.add_source(topic_id, {"title": title, "url": url})
        else:
            content.add_link(topic_id, url, title, "from your browser")
        have.add(url)
        saved += 1
    return {"saved": saved}
