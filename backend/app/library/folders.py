"""Folders as one tree, and the ones you chose to hide. Nothing on disk is touched."""
from __future__ import annotations

from pathlib import Path
from typing import Any

from ..db import connect


def hidden_paths() -> list[Path]:
    with connect() as conn:
        return [Path(r["path"]) for r in conn.execute("SELECT path FROM library_hidden ORDER BY path")]


def is_hidden(path: str, hidden: list[Path]) -> bool:
    return any(Path(path).is_relative_to(h) for h in hidden)


def set_hidden(path: str, hidden: bool) -> None:
    with connect() as conn:
        if not hidden:
            conn.execute("DELETE FROM library_hidden WHERE path=?", (path,))
            return
        roots = [Path(r["path"]) for r in conn.execute("SELECT path FROM library_folder")]
        if not any(Path(path).is_relative_to(root) for root in roots):
            raise ValueError("That folder is not in your library")
        conn.execute("INSERT OR IGNORE INTO library_hidden (path) VALUES (?)", (str(Path(path)),))


def _node(path: Path, name: str) -> dict[str, Any]:
    return {"path": str(path), "name": name, "folder_id": None, "count": 0, "children": {}, "files": []}


def _finish(node: dict[str, Any]) -> dict[str, Any]:
    children = [_finish(c) for c in node["children"].values()]
    node["children"] = sorted(children, key=lambda c: c["name"].lower())
    node["files"].sort(key=lambda f: f["title"].lower())
    node["count"] = len(node["files"]) + sum(c["count"] for c in children)
    return node


def folder_tree() -> dict[str, Any]:
    """An added folder that sits inside another is shown inside it. Hidden folders are listed apart."""
    with connect() as conn:
        added = [(Path(r["path"]), r["id"], r["source"]) for r in conn.execute("SELECT id, path, source FROM library_folder")]
        files = conn.execute(
            """SELECT r.id, r.title, r.path_or_url FROM resource r JOIN resource_index ri ON ri.resource_id=r.id
               WHERE COALESCE(r.status,'active') NOT IN ('archived','removed')""").fetchall()
    roots: dict[Path, dict[str, Any]] = {}

    def find(path: Path) -> dict[str, Any] | None:
        root = next((r for r in roots if path.is_relative_to(r)), None)
        if root is None:
            return None
        node = roots[root]
        current = root
        for part in path.relative_to(root).parts:
            current = current / part
            node = node["children"].setdefault(part.lower(), _node(current, part))
        return node

    for path, folder_id, source in sorted(added, key=lambda a: len(a[0].parts)):
        node = find(path)
        if node is None:
            node = roots[path] = _node(path, source or str(path))  # named after your folder, not the copy
        node["folder_id"] = folder_id
    for row in files:
        node = find(Path(row["path_or_url"]).parent)
        if node is not None:
            node["files"].append({"id": row["id"], "title": row["title"]})

    hidden = hidden_paths()

    def prune(node: dict[str, Any]) -> None:
        node["children"] = {k: c for k, c in node["children"].items() if not is_hidden(c["path"], hidden)}
        for child in node["children"].values():
            prune(child)

    visible = [node for path, node in roots.items() if not is_hidden(str(path), hidden)]
    for node in visible:
        prune(node)
    return {"roots": [_finish(n) for n in visible], "hidden": [str(h) for h in hidden]}
