"""The vault app's full backup (.json): turn it into the same items the zip import uses.

Links become sources; notes, discoveries and saved text become notes; pictures, audio and video
are kept as files. The activity timeline and deleted items are left behind.
"""
from __future__ import annotations

import base64
import binascii
import mimetypes
import re
from pathlib import Path
from typing import Any
from urllib.parse import unquote_to_bytes

from ..library.copies import files_root

_UNSORTED = "Unsorted (Research Vault)"


def _decode(data_url: str) -> tuple[str, bytes] | None:
    head, comma, payload = data_url.partition(",")
    if not comma or not head.startswith("data:"):
        return None
    try:
        raw = base64.b64decode(payload) if head.endswith(";base64") else unquote_to_bytes(payload)
    except (binascii.Error, ValueError):
        return None
    return head[5:].split(";")[0] or "application/octet-stream", raw


def _resource(r: dict[str, Any], attachments: dict[str, str]) -> dict[str, Any]:
    title, url = str(r.get("title") or "").strip(), str(r.get("url") or "").strip()
    if url.startswith("db://"):
        url = str(attachments.get(url[5:]) or "")
    base = {"id": r["id"], "title": title[:300], "body": "", "url": "", "type": "note"}
    if url.startswith(("http://", "https://")):
        return {**base, "type": "link", "url": url, "title": title[:300] or url[:300]}
    decoded = _decode(url) if url.startswith("data:") else None
    if decoded and decoded[0].startswith("text/"):
        return {**base, "body": decoded[1].decode("utf-8", errors="replace").strip()}
    if decoded:
        return {**base, "file": decoded}
    return {**base, "body": "" if url.startswith("data:") else url}  # something typed where the link goes


def read(data: Any) -> tuple[list[dict[str, Any]], dict[str, str]]:
    if not isinstance(data, dict) or not isinstance(data.get("topics"), list) or "_version" not in data:
        raise ValueError("That is not a Research Vault backup")
    attachments = data.get("_attachments") or {}
    items: list[dict[str, Any]] = []
    names: dict[str, str] = {}
    topics = list(data["topics"])
    if data.get("unsortedResources"):
        topics.append({"id": "unsorted", "name": _UNSORTED, "resources": data["unsortedResources"]})
    for topic in topics:
        name = str(topic.get("name") or "").strip()[:200]
        if not name:
            continue
        names[topic["id"]] = name
        resources = topic.get("resources") or []
        found = [_resource(r, attachments) for r in resources]
        listed = {r.get("sourceId") for r in resources}
        found += [_resource(s, attachments) for s in topic.get("sources") or [] if s["id"] not in listed]
        found += [{"id": n["id"], "type": "note", "title": "", "url": "", "body": str(n.get("text") or "")} for n in topic.get("notes") or []]
        found += [{"id": d["id"], "type": "note", "title": str(d.get("title") or ""), "url": "", "body": str(d.get("statement") or "")}
                  for d in topic.get("discoveries") or []]
        items += [{**item, "topic_id": topic["id"]} for item in found if item["title"] or item["body"].strip() or item["url"] or "file" in item]
    return items, names


def _safe(name: str) -> str:
    return re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", name).strip(" .")[:80] or "file"


def save_file(topic: str, item: dict[str, Any]) -> Path:
    """Write an attachment into Alverri's files folder, never over a different file."""
    mime, raw = item["file"]
    name = _safe(item["title"])
    if not Path(name).suffix:
        name += mimetypes.guess_extension(mime) or ".bin"
    target = files_root() / "research-vault" / _safe(topic) / name
    if target.exists() and target.read_bytes() != raw:
        target = target.with_name(f"{target.stem}-{_safe(item['id'])[-9:]}{target.suffix}")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(raw)
    return target
