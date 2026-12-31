"""Bring research over from the Research Knowledge Vault: its alverri-import.zip or its full .json backup.

From a zip only the list inside (manifest.json) is read. All text is data, never instructions.
Items with no topic are the vault's index of computer folders, not research, so they are left out.
"""
from __future__ import annotations

import json
import sqlite3
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any

from ..db import connect, get_db_path
from ..imports.parser import norm_topic_name
from ..research import service as research
from ..tree import service as tree
from . import full_backup

_AS_SOURCE = {"link", "source", "video", "image", "audio"}


def _read(path: str) -> tuple[list[dict[str, Any]], dict[str, str]]:
    """Items that sit in a topic, and topic names by their vault id."""
    file = Path(path.strip().strip('"'))
    if file.suffix.lower() == ".json" and file.is_file():
        try:
            return full_backup.read(json.loads(file.read_text(encoding="utf-8-sig")))
        except (json.JSONDecodeError, UnicodeDecodeError, KeyError, TypeError, AttributeError):
            raise ValueError("That is not a Research Vault backup") from None
    if file.suffix.lower() != ".zip" or not file.is_file():
        raise ValueError("Choose a Research Vault .json backup or alverri-import .zip")
    try:
        with zipfile.ZipFile(file) as z:
            data = json.loads(z.read("manifest.json"))
    except (zipfile.BadZipFile, KeyError, json.JSONDecodeError):
        raise ValueError("That zip is not a Research Vault export") from None
    if data.get("source_app") != "research-knowledge-vault" or data.get("version") != 1:
        raise ValueError("That zip is not a Research Vault export (version 1)")
    names = {t["id"]: str(t.get("title") or "").strip()[:200] for t in data.get("topics", [])}
    return [i for i in data.get("items", []) if names.get(i.get("topic_id"))], names


def _shape(item: dict[str, Any]) -> dict[str, str]:
    title = str(item.get("title") or "").strip()
    body = str(item.get("body") or "").strip()
    url = str(item.get("url") or "").strip()
    if "file" in item:
        return {"kind": "file", "title": title, "url": "", "text": ""}
    if item.get("type") in _AS_SOURCE and url:
        return {"kind": "source", "title": title or url, "url": url, "text": body}
    text = body if not title or body.startswith(title) else f"{title}\n{body}".strip()
    return {"kind": "note", "title": title, "url": url, "text": text}


def preview(path: str) -> list[dict[str, Any]]:
    items, names = _read(path)
    topics: dict[str, dict[str, Any]] = {}
    seen: set[tuple[str, str]] = set()
    for item in items:
        shaped = _shape(item)
        key = norm_topic_name(names[item["topic_id"]])  # same name, same topic
        if shaped["kind"] == "source":  # the old app often kept a link twice
            if (key, shaped["url"]) in seen:
                continue
            seen.add((key, shaped["url"]))
        topic = topics.setdefault(key, {"id": item["topic_id"], "title": names[item["topic_id"]], "items": []})
        topic["items"].append({"id": item["id"], "kind": shaped["kind"], "title": (shaped["title"] or shaped["text"])[:100], "url": shaped["url"][:200]})
    return sorted(topics.values(), key=lambda t: t["title"].lower())


def backup_database() -> str:
    source = Path(get_db_path())
    target = source.with_name(f"{source.stem}.backup-before-vault-{datetime.now():%Y%m%d-%H%M%S}.db")
    with connect() as conn:
        copy = sqlite3.connect(target)
        conn.backup(copy)
        copy.close()
    return str(target)


def apply(path: str, item_ids: list[str]) -> dict[str, Any]:
    items, names = _read(path)
    wanted = set(item_ids)
    chosen = [i for i in items if i["id"] in wanted]
    if not chosen:
        raise ValueError("Tick at least one item")
    backup = backup_database()
    known = {norm_topic_name(t["title"]): t["id"] for t in tree.list_topics()}
    counts = {"topics": 0, "sources": 0, "notes": 0, "already": 0}
    grouped: dict[str, list[dict[str, Any]]] = {}
    for item in chosen:
        grouped.setdefault(item["topic_id"], []).append(item)
    for vault_id, group in grouped.items():
        key = norm_topic_name(names[vault_id])
        if key not in known:
            known[key] = tree.create_topic(names[vault_id], "research")["id"]
            counts["topics"] += 1
        topic_id = known[key]
        board = research.get_board(topic_id)
        urls = {s["url"] for s in board["sources"]}
        texts = {f["text"] for f in board["findings"]}
        for item in group:
            shaped = _shape(item)
            if shaped["kind"] == "file":
                saved = full_backup.save_file(names[vault_id], item)
                where = saved.relative_to(full_backup.files_root()).as_posix()
                shaped = {"kind": "note", "title": shaped["title"], "url": "",
                          "text": f"{shaped['title']}\nFile saved in your Alverri files folder: {where}"}
            source_id = None
            if shaped["kind"] == "source":
                if shaped["url"] in urls:
                    counts["already"] += 1
                    continue
                source_id = research.add_source(topic_id, shaped)
                urls.add(shaped["url"])
                counts["sources"] += 1
            if shaped["text"] and shaped["text"] not in texts:
                research.add_finding(topic_id, shaped["text"], source_id)
                texts.add(shaped["text"])
                counts["notes"] += 1
            elif shaped["kind"] == "note":
                counts["already"] += 1
    return {**counts, "backup": backup}
