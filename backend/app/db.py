from __future__ import annotations

import sqlite3
from contextvars import ContextVar
from pathlib import Path

from .config import settings


def _resolve_db_path(url: str) -> Path:
    prefix = "sqlite:///"
    if not url.startswith(prefix):
        raise ValueError("Only sqlite:/// URLs are supported")
    raw = url[len(prefix):]
    path = Path(raw)
    if not path.is_absolute():
        # resolve relative to backend/ (parent of app/)
        backend_dir = Path(__file__).resolve().parent.parent
        path = (backend_dir / path).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


MAIN = "main"
# whose data this request (or background job) is working with
profile: ContextVar[str] = ContextVar("profile", default=MAIN)


def main_db_path() -> Path:
    return _resolve_db_path(settings.database_url)


def get_db_path() -> Path:
    """The first profile keeps the original database; every other has a folder of its own."""
    main = main_db_path()
    who = profile.get()
    if who == MAIN:
        return main
    path = main.parent / "profiles" / who / main.name
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(get_db_path(), timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 30000")
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA synchronous = NORMAL")
    return conn


def repoint(conn: sqlite3.Connection, table: str, old: int, new: int, skip: tuple[str, ...] = ()) -> None:
    """Move every row that refers to one record of `table` over to another. A row the other already has stays put."""
    for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall():
        name = row["name"]
        if name in skip:
            continue
        for key in conn.execute(f'PRAGMA foreign_key_list("{name}")').fetchall():
            if key["table"] == table:
                conn.execute(f'UPDATE OR IGNORE "{name}" SET "{key["from"]}"=? WHERE "{key["from"]}"=?', (new, old))


def _migrations_dir() -> Path:
    return Path(__file__).resolve().parent / "migrations"


def known_migrations() -> list[str]:
    return sorted(path.name for path in _migrations_dir().glob("*.sql"))


def apply_migrations() -> list[str]:
    applied: list[str] = []
    migrations = sorted(_migrations_dir().glob("*.sql"))
    with connect() as conn:
        conn.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (datetime('now')))"
        )
        done = {row["name"] for row in conn.execute("SELECT name FROM schema_migrations")}
        for path in migrations:
            name = path.name
            if name in done:
                continue
            sql = path.read_text(encoding="utf-8")
            conn.executescript(sql)
            conn.execute("INSERT INTO schema_migrations (name) VALUES (?)", (name,))
            applied.append(name)
        conn.commit()
    return applied
