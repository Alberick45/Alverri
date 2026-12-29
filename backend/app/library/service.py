from __future__ import annotations

import hashlib
import os
import re
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

from ..db import connect
from . import folders

SUPPORTED_EXTS = {".pdf", ".docx", ".md", ".txt"}


def _norm_path(p: str) -> str:
    return str(Path(p).expanduser().resolve())


def _file_hash(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _read_text_file(path: Path) -> list[tuple[str, str]]:
    text = path.read_text(encoding="utf-8", errors="ignore")
    return [("Document", text)]


def _read_md_file(path: Path) -> list[tuple[str, str]]:
    text = path.read_text(encoding="utf-8", errors="ignore")
    sections: list[tuple[str, str]] = []
    current = "Document"
    buf: list[str] = []
    for line in text.splitlines():
        if line.startswith("#"):
            if buf:
                sections.append((current, "\n".join(buf).strip()))
                buf = []
            current = line.lstrip("#").strip() or "Section"
        else:
            buf.append(line)
    if buf:
        sections.append((current, "\n".join(buf).strip()))
    return [(s, t) for s, t in sections if t] or [("Document", text)]


def _read_pdf_file(path: Path) -> list[tuple[str, str]]:
    from pypdf import PdfReader

    reader = PdfReader(str(path))
    out: list[tuple[str, str]] = []
    for i, page in enumerate(reader.pages, start=1):
        text = (page.extract_text() or "").strip()
        if text:
            out.append((f"Page {i}", text))
    return out


def _read_docx_file(path: Path) -> list[tuple[str, str]]:
    from docx import Document

    doc = Document(str(path))
    sections: list[tuple[str, str]] = []
    current = "Document"
    buf: list[str] = []
    for para in doc.paragraphs:
        style = (para.style.name or "").lower() if para.style else ""
        text = (para.text or "").strip()
        if not text:
            continue
        if style.startswith("heading"):
            if buf:
                sections.append((current, "\n".join(buf).strip()))
                buf = []
            current = text
        else:
            buf.append(text)
    if buf:
        sections.append((current, "\n".join(buf).strip()))
    return [(s, t) for s, t in sections if t]


def extract_sections(path: Path) -> list[tuple[str, str]]:
    ext = path.suffix.lower()
    if ext == ".pdf":
        return _read_pdf_file(path)
    if ext == ".docx":
        return _read_docx_file(path)
    if ext == ".md":
        return _read_md_file(path)
    if ext == ".txt":
        return _read_text_file(path)
    return []


def _chunk_text(text: str, max_chars: int = 1200) -> list[str]:
    text = " ".join(text.split())
    if not text:
        return []
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(len(text), start + max_chars)
        # prefer sentence-ish break
        if end < len(text):
            dot = text.rfind(". ", start + 200, end)
            if dot != -1:
                end = dot + 1
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        start = end
    return chunks


def _is_under(child: Path, parent: Path) -> bool:
    try:
        child.resolve().relative_to(parent.resolve())
        return True
    except Exception:
        return False


def list_folders() -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute("SELECT id, path, added_at FROM library_folder ORDER BY added_at DESC").fetchall()
        return [dict(r) for r in rows]


def add_folder(path: str) -> dict[str, Any]:
    norm = _norm_path(path)
    p = Path(norm)
    if not p.exists() or not p.is_dir():
        raise ValueError("Folder not found")
    with connect() as conn:
        existing = conn.execute("SELECT id, path FROM library_folder").fetchall()
        for row in existing:
            ep = Path(row["path"])
            if _is_under(p, ep) or _is_under(ep, p):
                if str(ep.resolve()) == str(p.resolve()):
                    out = conn.execute("SELECT id, path, added_at FROM library_folder WHERE id=?", (row["id"],)).fetchone()
                    return dict(out)
                raise ValueError(f"This folder overlaps with an already added folder: {row['path']}. Remove one or choose a different folder to avoid indexing the same files twice.")
        conn.execute("INSERT OR IGNORE INTO library_folder (path) VALUES (?)", (norm,))
        conn.commit()
        row = conn.execute("SELECT id, path, added_at FROM library_folder WHERE path = ?", (norm,)).fetchone()
        return dict(row)


def remove_folder(folder_id: int) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM library_folder WHERE id = ?", (folder_id,))
        conn.commit()


def _upsert_resource(conn: sqlite3.Connection, folder_id: int, path: Path) -> tuple[int, bool]:
    norm = str(path.resolve())
    stat = path.stat()
    mtime_ns = stat.st_mtime_ns
    size_bytes = stat.st_size
    existing = conn.execute(
        "SELECT r.id, r.hash, r.status, ri.mtime_ns, ri.size_bytes FROM resource r JOIN resource_index ri ON ri.resource_id = r.id WHERE r.path_or_url = ?",
        (norm,),
    ).fetchone()
    if existing and str(existing["status"] or "active") == "removed":
        return int(existing["id"]), False
    if existing and int(existing["mtime_ns"]) == mtime_ns and int(existing["size_bytes"]) == size_bytes:
        return int(existing["id"]), False

    file_hash = _file_hash(path)
    if existing and existing["hash"] == file_hash:
        conn.execute(
            "UPDATE resource_index SET mtime_ns = ?, size_bytes = ?, status = 'indexed', indexed_at = datetime('now') WHERE resource_id = ?",
            (mtime_ns, size_bytes, existing["id"]),
        )
        return int(existing["id"]), False

    if existing:
        resource_id = int(existing["id"])
        conn.execute("UPDATE resource SET title = ?, hash = ? WHERE id = ?", (path.name, file_hash, resource_id))
        conn.execute(
            "UPDATE resource_index SET folder_id=?, mtime_ns=?, size_bytes=?, status='indexed', indexed_at=datetime('now') WHERE resource_id=?",
            (folder_id, mtime_ns, size_bytes, resource_id),
        )
        conn.execute("DELETE FROM resource_chunk WHERE resource_id = ?", (resource_id,))
        conn.execute("DELETE FROM resource_fts WHERE resource_id = ?", (str(resource_id),))
    else:
        cur = conn.execute(
            "INSERT INTO resource (path_or_url, title, hash, status) VALUES (?, ?, ?, 'active')",
            (norm, path.name, file_hash),
        )
        resource_id = int(cur.lastrowid)
        conn.execute(
            "INSERT INTO resource_index (resource_id, folder_id, mtime_ns, size_bytes, status) VALUES (?, ?, ?, ?, 'indexed')",
            (resource_id, folder_id, mtime_ns, size_bytes),
        )

    sections = extract_sections(path)
    chunk_index = 0
    for page_or_section, text in sections:
        for chunk in _chunk_text(text):
            cur = conn.execute(
                "INSERT INTO resource_chunk (resource_id, page_or_section, chunk_index, text) VALUES (?, ?, ?, ?)",
                (resource_id, page_or_section, chunk_index, chunk),
            )
            chunk_id = int(cur.lastrowid)
            conn.execute(
                "INSERT INTO resource_fts (text, title, path_or_url, page_or_section, resource_id, chunk_id) VALUES (?, ?, ?, ?, ?, ?)",
                (chunk, path.name, norm, page_or_section, str(resource_id), str(chunk_id)),
            )
            chunk_index += 1
    return resource_id, True


def index_folder(folder_id: int, progress: dict[str, Any] | None = None) -> dict[str, Any]:
    with connect() as conn:
        folder = conn.execute("SELECT id, path FROM library_folder WHERE id = ?", (folder_id,)).fetchone()
        if not folder:
            raise ValueError("Folder not found")
        root = Path(folder["path"])
        if not root.exists():
            raise ValueError("Folder no longer exists on disk")

        scanned = 0
        indexed = 0
        skipped = 0
        seen_paths: set[str] = set()
        for dirpath, _, filenames in os.walk(root):
            for name in filenames:
                path = Path(dirpath) / name
                if path.suffix.lower() not in SUPPORTED_EXTS:
                    continue
                norm = str(path.resolve())
                # avoid double-indexing when overlapping folders exist
                owner = conn.execute(
                    "SELECT ri.folder_id FROM resource r JOIN resource_index ri ON ri.resource_id=r.id WHERE r.path_or_url=?",
                    (norm,),
                ).fetchone()
                if owner and int(owner["folder_id"]) != folder_id:
                    continue
                seen_paths.add(norm)
                if progress is not None:
                    progress["current_file"] = name
                    progress["status"] = "running"
                _, changed = _upsert_resource(conn, folder_id, path)
                scanned += 1
                if changed:
                    indexed += 1
                else:
                    skipped += 1
                if progress is not None:
                    progress["scanned"] = scanned
                    progress["indexed"] = indexed
                    progress["skipped"] = skipped
                    progress["current_file"] = name
                if scanned % 10 == 0:
                    conn.commit()

        # remove missing files that belonged to this folder (only active ones)
        rows = conn.execute(
            "SELECT r.id, r.path_or_url FROM resource r JOIN resource_index ri ON ri.resource_id = r.id WHERE ri.folder_id = ? AND COALESCE(r.status,'active') != 'removed'",
            (folder_id,),
        ).fetchall()
        removed = 0
        for r in rows:
            if r["path_or_url"] not in seen_paths:
                conn.execute("DELETE FROM resource WHERE id = ?", (r["id"],))
                conn.execute("DELETE FROM resource_fts WHERE resource_id = ?", (str(r["id"]),))
                removed += 1

        conn.commit()
        result = {"folder_id": folder_id, "scanned": scanned, "indexed": indexed, "skipped": skipped, "removed": removed}
        if progress is not None:
            progress.update(result)
        return result


_jobs: dict[int, dict[str, Any]] = {}
_jobs_lock = threading.Lock()


def get_index_status(folder_id: int) -> dict[str, Any] | None:
    with _jobs_lock:
        job = _jobs.get(folder_id)
        return dict(job) if job else None


def start_index_job(folder_id: int) -> dict[str, Any]:
    with _jobs_lock:
        existing = _jobs.get(folder_id)
        if existing and existing.get("status") == "running":
            return dict(existing)
        job = {
            "folder_id": folder_id,
            "status": "running",
            "scanned": 0,
            "indexed": 0,
            "skipped": 0,
            "removed": 0,
            "error": None,
            "started_at": time.time(),
            "finished_at": None,
        }
        _jobs[folder_id] = job

    def run() -> None:
        try:
            result = index_folder(folder_id, progress=_jobs[folder_id])
            with _jobs_lock:
                _jobs[folder_id].update({**result, "status": "done", "finished_at": time.time(), "error": None})
        except Exception as e:
            with _jobs_lock:
                _jobs[folder_id].update({"status": "error", "error": str(e), "finished_at": time.time()})

    t = threading.Thread(target=run, daemon=True, name=f"alverri-index-{folder_id}")
    t.start()
    return get_index_status(folder_id) or {"folder_id": folder_id, "status": "running"}


def list_resources(folder_id: int | None = None, include_hidden: bool = False) -> list[dict[str, Any]]:
    with connect() as conn:
        base = """SELECT r.id, r.path_or_url, r.title, r.hash, COALESCE(r.status,'active') AS status, ri.status AS index_status, ri.indexed_at, ri.folder_id,
                         lf.path AS folder_path
                  FROM resource r
                  JOIN resource_index ri ON ri.resource_id = r.id
                  JOIN library_folder lf ON lf.id = ri.folder_id"""
        where = [] if include_hidden else ["COALESCE(r.status,'active') NOT IN ('archived','removed')"]
        params: list[Any] = []
        if folder_id is not None:
            where.append("ri.folder_id = ?")
            params.append(folder_id)
        sql = base + (" WHERE " + " AND ".join(where) if where else "") + " ORDER BY lf.path COLLATE NOCASE, r.title COLLATE NOCASE"
        rows = conn.execute(sql, params).fetchall()
        out = []
        hidden = folders.hidden_paths()
        for r in rows:
            d = dict(r)
            if folders.is_hidden(d["path_or_url"], hidden):
                continue
            try:
                rel = str(Path(d["path_or_url"]).resolve().relative_to(Path(d["folder_path"]).resolve()))
            except Exception:
                rel = d["title"]
            d["relative_path"] = rel
            d["ext"] = Path(d["title"]).suffix.lower().lstrip(".")
            out.append(d)
        return out


def link_resource_to_topic(topic_id: int, resource_id: int) -> None:
    with connect() as conn:
        t = conn.execute("SELECT 1 FROM topic WHERE id=?", (topic_id,)).fetchone()
        r = conn.execute("SELECT 1 FROM resource WHERE id=?", (resource_id,)).fetchone()
        if not t or not r:
            raise ValueError("Topic or resource not found")
        conn.execute("INSERT OR IGNORE INTO topic_resource (topic_id, resource_id) VALUES (?, ?)", (topic_id, resource_id))
        conn.commit()


def unlink_resource_from_topic(topic_id: int, resource_id: int) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM topic_resource WHERE topic_id=? AND resource_id=?", (topic_id, resource_id))
        conn.commit()


def list_topic_resources(topic_id: int) -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute(
            """SELECT r.id, r.path_or_url, r.title, COALESCE(r.status,'active') AS status
               FROM resource r JOIN topic_resource tr ON tr.resource_id = r.id
               WHERE tr.topic_id = ? AND COALESCE(r.status,'active') NOT IN ('removed')
               ORDER BY r.title COLLATE NOCASE""",
            (topic_id,),
        ).fetchall()
        return [dict(r) for r in rows]


def get_resource_file(resource_id: int) -> dict[str, Any]:
    with connect() as conn:
        row = conn.execute(
            """SELECT r.id, r.path_or_url, r.title
               FROM resource r
               JOIN resource_index ri ON ri.resource_id = r.id
               WHERE r.id = ? AND COALESCE(r.status,'active') != 'removed'""",
            (resource_id,),
        ).fetchone()
        if not row:
            raise ValueError("Resource not found")
        path = Path(row["path_or_url"]).resolve()
        if not path.exists() or not path.is_file():
            raise ValueError("File not found on disk")
        return {"id": row["id"], "title": row["title"], "path": str(path), "suffix": path.suffix.lower()}


def search(query: str, topic_id: int | None = None, limit: int = 20) -> list[dict[str, Any]]:
    q = (query or "").strip()
    if not q:
        return []
    # basic FTS query; quote to avoid syntax errors from user input
    fts_q = '"' + q.replace('"', ' ') + '"'
    with connect() as conn:
        if topic_id is None:
            rows = conn.execute(
                """SELECT f.resource_id, f.chunk_id, f.title, f.path_or_url, f.page_or_section,
                          snippet(resource_fts, 0, '[', ']', ' ... ', 14) AS snippet
                   FROM resource_fts f
                   JOIN resource r ON r.id = CAST(f.resource_id AS INTEGER)
                   WHERE resource_fts MATCH ? AND COALESCE(r.status,'active') NOT IN ('archived','removed')
                   ORDER BY rank LIMIT ?""",
                (fts_q, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """SELECT f.resource_id, f.chunk_id, f.title, f.path_or_url, f.page_or_section,
                          snippet(resource_fts, 0, '[', ']', ' ... ', 14) AS snippet
                   FROM resource_fts f
                   JOIN topic_resource tr ON tr.resource_id = CAST(f.resource_id AS INTEGER)
                   JOIN resource r ON r.id = CAST(f.resource_id AS INTEGER)
                   WHERE resource_fts MATCH ? AND tr.topic_id = ? AND COALESCE(r.status,'active') NOT IN ('archived','removed')
                   ORDER BY rank LIMIT ?""",
                (fts_q, topic_id, limit),
            ).fetchall()
        hidden = folders.hidden_paths()
        return [dict(r) for r in rows if not folders.is_hidden(r["path_or_url"], hidden)]


def set_resource_status(resource_id: int, status: str) -> dict[str, Any]:
    allowed = {"active", "done", "archived", "removed"}
    if status not in allowed:
        raise ValueError("Invalid status")
    with connect() as conn:
        row = conn.execute("SELECT id FROM resource WHERE id=?", (resource_id,)).fetchone()
        if not row:
            raise ValueError("Resource not found")
        conn.execute("UPDATE resource SET status=? WHERE id=?", (status, resource_id))
        if status == "removed":
            conn.execute("DELETE FROM resource_chunk WHERE resource_id=?", (resource_id,))
            conn.execute("DELETE FROM resource_fts WHERE resource_id=?", (str(resource_id),))
            conn.execute("DELETE FROM topic_resource WHERE resource_id=?", (resource_id,))
            conn.execute("DELETE FROM course_resource WHERE resource_id=?", (resource_id,))
        conn.commit()
        out = conn.execute("SELECT id, path_or_url, title, COALESCE(status,'active') AS status FROM resource WHERE id=?", (resource_id,)).fetchone()
        return dict(out)


def link_resource_to_course(course_id: int, resource_id: int) -> None:
    with connect() as conn:
        c = conn.execute("SELECT id FROM course WHERE id=?", (course_id,)).fetchone()
        r = conn.execute("SELECT id FROM resource WHERE id=? AND COALESCE(status,'active')!='removed'", (resource_id,)).fetchone()
        if not c or not r:
            raise ValueError("Course or resource not found")
        conn.execute("INSERT OR IGNORE INTO course_resource (course_id, resource_id) VALUES (?,?)", (course_id, resource_id))
        conn.commit()


def unlink_resource_from_course(course_id: int, resource_id: int) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM course_resource WHERE course_id=? AND resource_id=?", (course_id, resource_id))
        conn.commit()


def list_course_resources(course_id: int) -> list[dict[str, Any]]:
    with connect() as conn:
        rows = conn.execute(
            """SELECT r.id, r.title, r.path_or_url, COALESCE(r.status,'active') AS status
               FROM resource r JOIN course_resource cr ON cr.resource_id=r.id
               WHERE cr.course_id=? AND COALESCE(r.status,'active')!='removed'
               ORDER BY r.title COLLATE NOCASE""",
            (course_id,),
        ).fetchall()
        return [dict(r) for r in rows]


def filed_resource_ids() -> set[int]:
    """Files that already belong to a course or have had topics read from them."""
    with connect() as conn:
        return {int(r[0]) for r in conn.execute("SELECT resource_id FROM course_resource UNION SELECT resource_id FROM topic_source")}
