"""A backup is a zip holding a copy of the whole database, so nothing the app stores gets left out."""
from __future__ import annotations

import json
import shutil
import sqlite3
import tempfile
import tomllib
import zipfile
from contextlib import closing
from datetime import datetime
from pathlib import Path
from typing import Any

from ..db import apply_migrations, connect, get_db_path, known_migrations

_CONFIG = Path(__file__).resolve().parents[3] / "config" / "backup.toml"
_DATA, _MANIFEST = "alverri.db", "manifest.json"
_FORMAT = 1


def max_bytes() -> int:
    return int(tomllib.loads(_CONFIG.read_text(encoding="utf-8"))["max_mb"]) * 1024 * 1024


def _copy_database(target: Path) -> None:
    """A consistent copy of the live database, as a single file."""
    with closing(connect()) as live, closing(sqlite3.connect(target)) as copy:
        live.backup(copy)
        copy.execute("PRAGMA journal_mode = DELETE")


def snapshot(label: str) -> str:
    """A copy of the database kept beside it, taken before a change that cannot be undone."""
    database = get_db_path()
    target = database.with_name(f"{database.stem}-before-{label}-{datetime.now():%Y%m%d-%H%M%S-%f}.db")
    _copy_database(target)
    return target.name


def export(preferences: dict[str, str]) -> tuple[Path, str]:
    """Write the backup zip to a temporary folder. The caller removes that folder after sending it."""
    folder = Path(tempfile.mkdtemp(prefix="alverri-export-"))
    _copy_database(folder / _DATA)
    now = datetime.now()
    manifest = {"app": "alverri", "format": _FORMAT, "created": now.isoformat(timespec="seconds"), "preferences": preferences}
    target = folder / f"alverri-backup-{now:%Y-%m-%d-%H%M}.zip"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as out:
        out.write(folder / _DATA, _DATA)
        out.writestr(_MANIFEST, json.dumps(manifest, indent=2))
    return target, target.name


def _unpack(archive: Path, folder: Path) -> tuple[Path, dict[str, Any]]:
    """Check the file really is an Alverri backup this version can read, before anything is touched."""
    wrong = ValueError("That is not an Alverri backup file.")
    database = folder / _DATA
    try:
        with zipfile.ZipFile(archive) as zipped:
            manifest = json.loads(zipped.read(_MANIFEST))
            if manifest.get("app") != "alverri":
                raise wrong
            if manifest.get("format") != _FORMAT or zipped.getinfo(_DATA).file_size > max_bytes():
                raise ValueError("This backup is too big, or was made by a newer version of Alverri.")
            with zipped.open(_DATA) as source, database.open("wb") as out:
                shutil.copyfileobj(source, out)
        with closing(sqlite3.connect(database)) as conn:
            if conn.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise ValueError("The database inside this backup is damaged.")
            made_with = {row[0] for row in conn.execute("SELECT name FROM schema_migrations")}
    except (zipfile.BadZipFile, KeyError, AttributeError, json.JSONDecodeError, UnicodeDecodeError, sqlite3.DatabaseError):
        raise wrong
    if not made_with:
        raise wrong
    if made_with - set(known_migrations()):
        raise ValueError("This backup was made by a newer version of Alverri. Update the app first.")
    return database, manifest


def check(archive: Path) -> dict[str, Any]:
    with tempfile.TemporaryDirectory() as folder:
        _, manifest = _unpack(archive, Path(folder))
    return {"created": str(manifest.get("created", ""))}


def restore(archive: Path) -> dict[str, Any]:
    """Replace all data with the backup's. What you have now is saved beside the database first."""
    with tempfile.TemporaryDirectory() as folder:
        database, manifest = _unpack(archive, Path(folder))
        current = get_db_path()
        safety = current.with_name(f"{current.stem}.before-restore-{datetime.now():%Y%m%d-%H%M%S-%f}.db")
        _copy_database(safety)
        with closing(sqlite3.connect(database)) as source, closing(connect()) as live:
            source.backup(live)
    apply_migrations()  # an older backup is brought up to date
    return {"safety_copy": safety.name, "preferences": manifest.get("preferences") or {}}
