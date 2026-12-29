from __future__ import annotations

from fastapi import APIRouter, HTTPException
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel

from ..handoff import service as handoff
from . import export, helpers, service

router = APIRouter(prefix="/api/research", tags=["research"])


class Board(BaseModel):
    question: str = ""
    draft: str = ""


class Source(BaseModel):
    title: str
    authors: str = ""
    year: str = ""
    venue: str = ""
    url: str = ""
    doi: str = ""


class Finding(BaseModel):
    text: str
    source_id: int | None = None


def _checked(work):
    try:
        return work()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/topics")
def topics() -> list[dict]:
    return service.list_topics()


class Answer(BaseModel):
    text: str


@router.get("/helpers")
def research_helpers() -> dict:
    return {**helpers.helpers(), "apps": handoff.apps()}


@router.post("/{topic_id}/answer", status_code=201)
def add_answer(topic_id: int, payload: Answer) -> dict:
    return _checked(lambda: helpers.add_answer(topic_id, payload.text))


@router.put("/sources/{item_id}/checked")
def check_source(item_id: int) -> dict:
    service.mark_checked(item_id)
    return {"status": "checked"}


@router.get("/{topic_id}")
def board(topic_id: int) -> dict:
    return {**_checked(lambda: service.get_board(topic_id)), "latex_installed": export.latex_installed()}


@router.put("/{topic_id}")
def save(topic_id: int, payload: Board) -> dict:
    _checked(lambda: service.save_board(topic_id, payload.question, payload.draft))
    return {"status": "saved"}


@router.post("/{topic_id}/sources", status_code=201)
def add_source(topic_id: int, payload: Source) -> dict:
    return {"id": _checked(lambda: service.add_source(topic_id, payload.model_dump()))}


@router.post("/{topic_id}/findings", status_code=201)
def add_finding(topic_id: int, payload: Finding) -> dict:
    return {"id": _checked(lambda: service.add_finding(topic_id, payload.text, payload.source_id))}


@router.delete("/sources/{item_id}")
def remove_source(item_id: int) -> dict:
    service.remove("research_source", item_id)
    return {"status": "deleted"}


@router.delete("/findings/{item_id}")
def remove_finding(item_id: int) -> dict:
    service.remove("research_finding", item_id)
    return {"status": "deleted"}


@router.get("/{topic_id}/export.{kind}", response_class=PlainTextResponse)
def download(topic_id: int, kind: str) -> PlainTextResponse:
    if kind not in ("tex", "bib"):
        raise HTTPException(status_code=404, detail="Export as .tex or .bib")
    data = service.checked_only(_checked(lambda: service.get_board(topic_id)))
    text = export.to_tex(data) if kind == "tex" else export.to_bib(data)
    return PlainTextResponse(text, headers={"Content-Disposition": f'attachment; filename="research.{kind}"'})
