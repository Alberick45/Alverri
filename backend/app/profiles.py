"""Who is using Alverri. Each profile's data is kept apart. This is for sharing a computer, not for secrets."""
from __future__ import annotations

import contextvars
import json
import re
import shutil
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime
from typing import Any, Callable, Iterator

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from starlette.responses import JSONResponse

from . import db
from .db import MAIN, apply_migrations, main_db_path

_ID = re.compile(r"^[a-z0-9]{1,16}$")
_lock = threading.Lock()


def _file():
    return main_db_path().parent / "profiles.json"


def all_profiles() -> list[dict[str, str]]:
    try:
        return json.loads(_file().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return [{"id": MAIN, "name": "Me", "avatar": "🐝"}]


def _save(rows: list[dict[str, str]]) -> None:
    temporary = _file().with_suffix(".tmp")
    temporary.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    temporary.replace(_file())


@contextmanager
def use(who: str) -> Iterator[None]:
    token = db.profile.set(who)
    try:
        yield
    finally:
        db.profile.reset(token)


def thread(target: Callable[[], None], name: str) -> threading.Thread:
    """A background job that stays in the profile that started it."""
    context = contextvars.copy_context()
    return threading.Thread(target=lambda: context.run(target), name=name, daemon=True)


def _checked(name: str, avatar: str) -> tuple[str, str]:
    name = " ".join(name.split())[:40]
    if not name:
        raise ValueError("Give the profile a name")
    if not (len(avatar) <= 8 or re.match(r"^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$", avatar)):
        raise ValueError("Choose a picture or one of the symbols")
    return name, avatar or "🙂"


def create(name: str, avatar: str) -> dict[str, str]:
    name, avatar = _checked(name, avatar)
    with _lock:
        rows = all_profiles()
        if any(r["name"].lower() == name.lower() for r in rows):
            raise ValueError("There is already a profile with that name")
        row = {"id": uuid.uuid4().hex[:8], "name": name, "avatar": avatar}
        with use(row["id"]):
            apply_migrations()
        _save([*rows, row])
    return row


def change(who: str, name: str, avatar: str) -> None:
    name, avatar = _checked(name, avatar)
    with _lock:
        rows = all_profiles()
        for row in rows:
            if row["id"] == who:
                row.update(name=name, avatar=avatar)
        _save(rows)


def remove(who: str) -> None:
    """Its data is moved aside, not erased."""
    if who == MAIN:
        raise ValueError("The first profile holds the data you already had, so it stays")
    with _lock:
        rows = all_profiles()
        if not any(r["id"] == who for r in rows):
            raise ValueError("No such profile")
        _save([r for r in rows if r["id"] != who])
    folder = main_db_path().parent / "profiles" / who
    removed = folder.parent / "_removed"
    removed.mkdir(parents=True, exist_ok=True)
    try:
        shutil.move(str(folder), str(removed / f"{who}-{datetime.now():%Y%m%d-%H%M%S}"))
    except OSError:  # still open somewhere: it stays where it is, out of the list
        pass


class ProfileMiddleware:
    """Each request says whose it is: a header from the app, or a cookie for plain links and downloads."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        headers = {k.decode("latin-1"): v.decode("latin-1") for k, v in scope["headers"]}
        cookie = re.search(r"(?:^|;\s*)alverri_profile=([a-z0-9]+)", headers.get("cookie", ""))
        who = headers.get("x-alverri-profile") or (cookie.group(1) if cookie else MAIN)
        path = scope["path"]
        if not _ID.match(who) or not any(r["id"] == who for r in all_profiles()):
            if path.startswith("/api/") and not path.startswith(("/api/profiles", "/api/health")):
                return await JSONResponse({"detail": "Choose a profile"}, status_code=409)(scope, receive, send)
            who = MAIN
        token = db.profile.set(who)
        try:
            await self.app(scope, receive, send)
        finally:
            db.profile.reset(token)


router = APIRouter(prefix="/api/profiles", tags=["profiles"])


class Person(BaseModel):
    name: str = Field(max_length=80)
    avatar: str = Field("", max_length=60000)


def _try(work):
    try:
        return work()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("")
def listing() -> list[dict[str, Any]]:
    return all_profiles()


@router.post("", status_code=201)
def add(payload: Person) -> dict:
    return _try(lambda: create(payload.name, payload.avatar))


@router.put("/{who}")
def edit(who: str, payload: Person) -> list[dict]:
    _try(lambda: change(who, payload.name, payload.avatar))
    return all_profiles()


@router.delete("/{who}")
def delete(who: str) -> list[dict]:
    from .reminders import service as reminders

    if who != MAIN and any(r["id"] == who for r in all_profiles()):
        with use(who):
            for reminder in reminders.list_reminders():
                reminders.delete(reminder["id"])
    _try(lambda: remove(who))
    return all_profiles()
