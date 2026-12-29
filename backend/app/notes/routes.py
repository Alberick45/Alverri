from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from . import service

router = APIRouter(prefix="/api/notes", tags=["notes"])


class NewNote(BaseModel):
    title: str = ""
    kind: str = "text"
    body: str


@router.get("/{topic_id}")
def list_notes(topic_id: int) -> list[dict]:
    return service.list_notes(topic_id)


@router.post("/{topic_id}", status_code=201)
def add_note(topic_id: int, payload: NewNote) -> dict:
    try:
        return service.add_note(topic_id, payload.title, payload.kind, payload.body)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/item/{note_id}", status_code=204)
def delete_note(note_id: int) -> None:
    service.delete_note(note_id)
