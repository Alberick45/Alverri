from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from . import discover, service

router = APIRouter(prefix="/api/browser", tags=["browser"])
MAX_TAKEOUT = 60 * 1024 * 1024


class Scan(BaseModel):
    profiles: list[str]
    days: int = Field(90, ge=1, le=3650)
    history: bool = True
    bookmarks: bool = True
    into: Literal["research", "all"] = "research"


class Item(BaseModel):
    url: str = Field(max_length=4000)
    title: str = Field("", max_length=300)
    topic_id: int


class Save(BaseModel):
    items: list[Item] = Field(max_length=5000)


def _checked(work):
    try:
        return work()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


class Link(BaseModel):
    url: str = Field(max_length=4000)
    title: str = Field("", max_length=300)
    kinds: list[str] = []
    about: str = Field("", max_length=600)


class Read(BaseModel):
    items: list[Link] = Field(max_length=40)
    into: Literal["research", "all"] = "research"


class Suggest(BaseModel):
    items: list[Link] = Field(max_length=30000)


@router.post("/read")
def read(payload: Read) -> dict:
    return discover.read([i.model_dump() for i in payload.items], payload.into)


@router.post("/suggest")
def suggest(payload: Suggest) -> dict:
    return {"groups": discover.suggest([i.model_dump() for i in payload.items])}


@router.get("/sources")
def sources() -> dict:
    return service.sources()


@router.post("/scan")
def scan(payload: Scan) -> dict:
    return _checked(lambda: service.scan(payload.profiles, payload.days, payload.history, payload.bookmarks, payload.into))


@router.post("/takeout")
async def takeout(request: Request, into: Literal["research", "all"] = "research") -> dict:
    # not a type a web page can send across sites without permission
    if request.headers.get("content-type") != "application/octet-stream":
        raise HTTPException(status_code=415, detail="Send the file as application/octet-stream")
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_TAKEOUT:
            raise HTTPException(status_code=413, detail="That file is over 60 MB")
    return await run_in_threadpool(lambda: _checked(lambda: service.scan_takeout(bytes(data), into)))


@router.post("/save")
def save(payload: Save) -> dict:
    return _checked(lambda: service.save([i.model_dump() for i in payload.items]))
