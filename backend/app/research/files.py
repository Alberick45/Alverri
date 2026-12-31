"""Pictures, recordings and documents attached to research, kept in Alverri's files folder."""
from __future__ import annotations

import re
from pathlib import Path

from ..library import copies
from . import helpers, service

FOLDERS = ("research", "research-vault")  # the second holds what came from the old app
# shown inside the page; anything else is downloaded, so a saved web page can never run here
INLINE = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
          ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".m4a": "audio/mp4",
          ".mp4": "video/mp4", ".webm": "video/webm", ".pdf": "application/pdf"}


def max_bytes() -> int:
    return int(helpers.settings()["max_file_mb"]) * 1024 * 1024


def save(topic_id: int, name: str, data: bytes) -> str:
    """Keep a file and note it on the board. Returns its place inside the files folder."""
    if not data:
        raise ValueError("That file is empty.")
    if len(data) > max_bytes():
        raise ValueError(f"That file is larger than {max_bytes() // 1024 // 1024} MB.")
    service.get_board(topic_id)  # the topic must exist
    safe = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", name).strip(" .")[-100:] or "file"
    folder = copies.files_root() / "research" / str(topic_id)
    folder.mkdir(parents=True, exist_ok=True)
    target, n = folder / safe, 1
    while target.exists() and target.read_bytes() != data:  # never write over another file
        n += 1
        target = folder / f"{Path(safe).stem} ({n}){Path(safe).suffix}"
    target.write_bytes(data)
    place = f"research/{topic_id}/{target.name}"
    service.add_finding(topic_id, f"Attached: {place}", None)
    return place


def locate(place: str) -> Path:
    root = copies.files_root().resolve()
    path = (root / place).resolve()
    if not any(path.is_relative_to(root / folder) for folder in FOLDERS) or not path.is_file():
        raise ValueError("That file is no longer there.")
    return path
