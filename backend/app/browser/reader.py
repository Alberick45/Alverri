"""Read a browser's bookmarks and history, or a Google Takeout watch history. Originals are never changed."""
from __future__ import annotations

import html
import json
import os
import re
import shutil
import sqlite3
import tempfile
import time
from pathlib import Path
from typing import Any

# Chrome counts microseconds from 1601
_EPOCH_GAP = 11_644_473_600


def profiles(roots: dict[str, str]) -> list[dict[str, Any]]:
    found = []
    for browser, folder in roots.items():
        base = Path(os.path.expandvars(folder))
        if not base.is_dir():
            continue
        try:
            names = json.loads((base / "Local State").read_text(encoding="utf-8"))["profile"]["info_cache"]
        except (OSError, ValueError, KeyError):
            names = {}
        for path in sorted(base.iterdir()):
            if any((path / f).is_file() for f in ("History", "Bookmarks", "AccountBookmarks")):
                label = names.get(path.name, {}).get("name") or path.name
                found.append({"id": f"{browser}|{path.name}", "browser": browser, "name": label, "path": path})
    return found


def bookmarks(profile: Path) -> list[dict[str, str]]:
    # newer Chrome keeps the bookmarks of a signed-in Google account in a second file
    trees = []
    for name in ("Bookmarks", "AccountBookmarks"):
        try:
            trees += json.loads((profile / name).read_text(encoding="utf-8"))["roots"].values()
        except (OSError, ValueError, KeyError, AttributeError):
            continue
    out: list[dict[str, str]] = []

    def walk(node: Any, folder: str) -> None:
        if not isinstance(node, dict):
            return
        if node.get("type") == "url":
            out.append({"url": node.get("url", ""), "title": node.get("name", ""), "folder": folder, "from": "bookmark"})
        for child in node.get("children", []):
            walk(child, node.get("name", ""))

    for node in trees:
        walk(node, "")
    return out


def history(profile: Path, days: int, limit: int) -> list[dict[str, str]]:
    source = profile / "History"
    if not source.is_file():
        return []
    since = int((time.time() - days * 86400 + _EPOCH_GAP) * 1_000_000)
    # the browser keeps the file locked, so read a copy and delete it straight after
    with tempfile.TemporaryDirectory() as tmp:
        copy = Path(tmp) / "History"
        try:
            shutil.copy2(source, copy)
            for extra in ("History-wal", "History-journal"):
                if (profile / extra).is_file():
                    shutil.copy2(profile / extra, Path(tmp) / extra)
            conn = sqlite3.connect(copy)
            try:
                rows = conn.execute("SELECT url, title FROM urls WHERE last_visit_time>=? AND hidden=0 ORDER BY visit_count DESC, last_visit_time DESC LIMIT ?", (since, limit)).fetchall()
            finally:
                conn.close()
        except (OSError, sqlite3.Error) as exc:
            raise ValueError(f"Could not read that history. Close the browser and try again. ({exc})") from exc
    return [{"url": url, "title": title or "", "folder": "", "from": "history"} for url, title in rows]


def takeout(data: bytes, limit: int) -> list[dict[str, str]]:
    """YouTube watch history from Google Takeout, as watch-history.json or .html."""
    text = data.decode("utf-8", errors="replace")
    pairs: list[tuple[str, str]] = []
    if text.lstrip().startswith("["):
        try:
            pairs = [(row.get("titleUrl", ""), re.sub(r"^(Watched|Visited) ", "", row.get("title", ""))) for row in json.loads(text) if isinstance(row, dict)]
        except ValueError as exc:
            raise ValueError("That JSON file could not be read") from exc
    else:
        found = re.findall(r'href="(https://www\.youtube\.com/watch\?v=[^"]+)"[^>]*>(.*?)</a>', text)
        pairs = [(html.unescape(url), html.unescape(title)) for url, title in found]
    out = [{"url": url, "title": title, "folder": "", "from": "youtube"} for url, title in pairs if url]
    if not out:
        raise ValueError("No watched videos found. Choose watch-history.json or watch-history.html from Takeout.")
    return out[:limit]
