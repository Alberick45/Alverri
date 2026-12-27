from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from . import service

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


@router.get("/lesson")
def lesson(topic_id: int, level: str = "beginner") -> dict:
    try:
        return service.build_lesson(topic_id, level)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/quiz")
def quiz(topic_id: int, level: str = "beginner") -> dict:
    try:
        return service.build_quiz(topic_id, level)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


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
