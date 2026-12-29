from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response

from . import service

router = APIRouter(prefix="/api/handoff", tags=["handoff"])


def _download(content: bytes | str, media: str, name: str) -> Response:
    return Response(content, media_type=media, headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.get("/pack")
def pack(topic_id: int | None = None) -> dict:
    try:
        return service.pack(topic_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/pages.pdf")
def pages(topic_id: list[int] = Query()) -> Response:
    try:
        return _download(service.pages_pdf(topic_id), "application/pdf", "today-pages.pdf")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/notes.md")
def notes(topic_id: list[int] = Query()) -> Response:
    try:
        return _download(service.notes_md(topic_id), "text/markdown; charset=utf-8", "today-notes.md")
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
