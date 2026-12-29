from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from ..imports import content
from . import practice, service

router = APIRouter(prefix="/api/study", tags=["study"])


class LessonRequest(BaseModel):
    topic_id: int
    level: str = "beginner"


class AttemptRequest(BaseModel):
    topic_id: int
    score: float = Field(ge=0, le=100)
    seconds: int = Field(default=0, ge=0)


@router.get("/topics")
def topics() -> list[dict]:
    return service.list_topics_for_study()


class CardRequest(BaseModel):
    topic_id: int
    question: str
    answer: str


@router.get("/material/{topic_id}")
def material(topic_id: int) -> dict:
    try:
        return service.get_material(topic_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/cards", status_code=201)
def add_card(payload: CardRequest) -> dict:
    try:
        return content.add_question(payload.topic_id, payload.question, payload.answer)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


class CheckRequest(BaseModel):
    topic_id: int
    item: str
    done: bool = False
    custom: bool = False


@router.get("/practice/{topic_id}")
def get_practice(topic_id: int) -> list[dict]:
    try:
        return service.get_practice(topic_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.put("/practice")
def check_practice(payload: CheckRequest) -> dict:
    try:
        practice.set_check(payload.topic_id, payload.item, payload.done, payload.custom)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"status": "saved"}


@router.get("/lesson")
def lesson(topic_id: int, level: str = "beginner") -> dict:
    try:
        return service.build_lesson(topic_id, level)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except OSError as e:
        raise HTTPException(status_code=502, detail=f"The model did not answer. Is it running? ({e})")


@router.get("/quiz")
def quiz(topic_id: int, level: str = "beginner") -> dict:
    try:
        return service.build_quiz(topic_id, level)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except OSError as e:
        raise HTTPException(status_code=502, detail=f"The model did not answer. Is it running? ({e})")


@router.post("/attempts")
def attempt(payload: AttemptRequest) -> dict:
    try:
        return service.record_attempt(payload.topic_id, payload.score, payload.seconds)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/progress/{topic_id}")
def progress(topic_id: int) -> dict:
    p = service.get_progress(topic_id)
    if not p:
        return {"topic_id": topic_id, "mastery": None, "next_review_date": None, "attempts_count": 0}
    return p
