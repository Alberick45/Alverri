"""Alverri's own copy of the folders you add. Originals are only ever read.

The copy of D:\\studies\\SEM 1 lives at <files>/D/studies/SEM 1, so a folder and its
subfolders always land in the same place and can be added in any order.
"""
from __future__ import annotations

import os
import shutil
import sqlite3
import tomllib
from fnmatch import fnmatch
from pathlib import Path
from typing import Any, Iterator

from ..db import connect, get_db_path

_CONFIG = Path(__file__).resolve().parents[3] / "config" / "library.toml"


def _config() -> dict[str, Any]:
    return tomllib.loads(_CONFIG.read_text(encoding="utf-8"))


def files_root() -> Path:
    return (get_db_path().parent / _config()["files_folder"]).resolve()


def mirror(source: Path) -> Path:
    drive = source.drive.strip("\\/:").replace("\\", "/")
    return files_root().joinpath(*[p for p in drive.split("/") if p], *source.parts[1:])


def walk(folder: Path) -> Iterator[Path]:
    """Every file under a folder, leaving out clutter and Office lock files."""
    skip = {name.lower() for name in _config()["skip_names"]}
    for dirpath, dirs, names in os.walk(folder):
        dirs[:] = [d for d in dirs if d.lower() not in skip]
        for name in names:
            if name.lower() not in skip and not fnmatch(name, "~$*") and not name.endswith(".alverri-part"):
                yield Path(dirpath) / name


def copy_folder(source: Path, progress: dict[str, Any] | None = None) -> list[str]:
    """Copy new and changed files. Nothing is deleted from the copy. Returns what could not be copied."""
    target, failed, wanted = mirror(source), [], []
    for path in walk(source):
        copy = target / path.relative_to(source)
        try:
            stat = path.stat()
            if not copy.exists() or stat.st_mtime_ns > copy.stat().st_mtime_ns:
                wanted.append((path, copy, stat.st_size))
        except OSError:
            failed.append(str(path.relative_to(source)))
    target.mkdir(parents=True, exist_ok=True)
    need, free = sum(size for *_, size in wanted), shutil.disk_usage(target).free
    if need > free:
        raise ValueError(f"Not enough disk space: {need // 1_000_000} MB to copy, {free // 1_000_000} MB free")
    for number, (path, copy, _) in enumerate(wanted, start=1):
        if progress is not None:
            progress.update({"phase": "copying", "current_file": path.name, "copied": number, "to_copy": len(wanted)})
        part = copy.with_name(copy.name + ".alverri-part")  # a stopped copy must not look finished
        try:
            copy.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, part)
            os.replace(part, copy)
        except OSError:
            part.unlink(missing_ok=True)
            failed.append(str(path.relative_to(source)))
    return failed


def _repoint(conn: sqlite3.Connection, old: Path, new: Path) -> None:
    """Records follow their files, keeping ids, so links to topics and courses stay."""
    if old == new:
        return
    # if a file has an old leftover record too, the one in your library moves first
    for row in conn.execute("SELECT id, path_or_url FROM resource ORDER BY id IN (SELECT resource_id FROM resource_index) DESC, id DESC").fetchall():
        path = Path(row["path_or_url"])
        if not path.is_relative_to(old):
            continue
        moved = new / path.relative_to(old)
        if not moved.exists() or conn.execute("SELECT 1 FROM resource WHERE path_or_url=?", (str(moved),)).fetchone():
            continue
        conn.execute("UPDATE resource SET path_or_url=? WHERE id=?", (str(moved), row["id"]))
        conn.execute("UPDATE resource_fts SET path_or_url=? WHERE resource_id=?", (str(moved), str(row["id"])))
    for row in conn.execute("SELECT path FROM library_hidden").fetchall():
        path = Path(row["path"])
        if path.is_relative_to(old):
            conn.execute("UPDATE OR REPLACE library_hidden SET path=? WHERE path=?", (str(new / path.relative_to(old)), row["path"]))


def add(path: str) -> int:
    """The folder's id. A folder already covered by another gives that one back."""
    source = Path(path).expanduser().resolve()
    if not source.is_dir():
        raise ValueError("Folder not found")
    root = files_root()
    if root.is_relative_to(source) or source.is_relative_to(root):
        raise ValueError("That folder contains Alverri's own files. Choose the folder your notes are in.")
    with connect() as conn:
        for row in conn.execute("SELECT id, path, source FROM library_folder").fetchall():
            if source.is_relative_to(Path(row["source"] or row["path"])):
                return int(row["id"])
        return int(conn.execute("INSERT INTO library_folder (path, source) VALUES (?, ?)", (str(mirror(source)), str(source))).lastrowid)


def bring_in(folder_id: int, progress: dict[str, Any] | None = None) -> list[str]:
    """Copy a folder in, and take over any added folder that sits inside it."""
    with connect() as conn:
        row = conn.execute("SELECT path, source FROM library_folder WHERE id=?", (folder_id,)).fetchone()
    if not row:
        raise ValueError("Folder not found")
    source = Path(row["source"] or row["path"])  # folders added before copying have no source yet
    target = mirror(source)
    if source.is_dir():
        failed = copy_folder(source, progress)
    elif target.is_dir():
        failed = []  # the original has gone; the copy is still here
    else:
        raise ValueError("Folder no longer exists on disk")
    with connect() as conn:
        others = conn.execute("SELECT id, path, source FROM library_folder WHERE id != ?", (folder_id,)).fetchall()
        for other in others:
            inner = Path(other["source"] or other["path"])
            if inner.is_relative_to(source):
                _repoint(conn, Path(other["path"]), mirror(inner))
                conn.execute("UPDATE resource_index SET folder_id=? WHERE folder_id=?", (folder_id, other["id"]))
                conn.execute("DELETE FROM library_folder WHERE id=?", (other["id"],))
        _repoint(conn, Path(row["path"]), target)
        _repoint(conn, source, target)  # also files kept from a folder you removed earlier
        conn.execute("UPDATE library_folder SET path=?, source=? WHERE id=?", (str(target), str(source), folder_id))
    return failed


def relocate() -> None:
    """After the Alverri folder (or its data) moves, point the records at where the copies are now."""
    with connect() as conn:
        for row in conn.execute("SELECT id, path, source FROM library_folder WHERE source IS NOT NULL").fetchall():
            target = mirror(Path(row["source"]))
            if str(target) != row["path"] and target.is_dir():
                _repoint(conn, Path(row["path"]), target)
                conn.execute("UPDATE library_folder SET path=? WHERE id=?", (str(target), row["id"]))


def open_files_folder() -> str:
    root = files_root()
    root.mkdir(parents=True, exist_ok=True)
    os.startfile(root)  # type: ignore[attr-defined]  # Windows only
    return str(root)
