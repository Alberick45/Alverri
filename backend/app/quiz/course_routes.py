from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..tree import guide
from . import course

router = APIRouter(prefix="/api/course-quiz", tags=["study"])


class Pasted(BaseModel):
    text: str = Field(max_length=500000)


class Answer(BaseModel):
    topic_id: int
    right: bool


class Answers(BaseModel):
    answers: list[Answer] = Field(max_length=100)


def _checked(work):
    try:
        return work()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("")
def overview() -> list[dict]:
    return course.overview()


class Summary(BaseModel):
    text: str = Field(max_length=60000)


class Level(BaseModel):
    level: str


@router.put("/level")
def set_level(payload: Level) -> dict:
    _checked(lambda: guide.set_level(payload.level))
    return {"level": payload.level}


@router.get("/{course_id}/guide")
def view_guide(course_id: int) -> dict:
    return guide.view(course_id)


@router.get("/{course_id}/guide/prompt")
def guide_prompt(course_id: int) -> dict:
    weak = next((c["weak"] for c in course.overview() if c["id"] == course_id), [])
    return {"prompt": _checked(lambda: guide.prompt(course_id, [t["title"] for t in weak[:8]]))}


@router.put("/{course_id}/guide")
def save_guide(course_id: int, payload: Summary) -> dict:
    _checked(lambda: guide.save_summary(course_id, payload.text))
    return guide.view(course_id)


@router.get("/{course_id}")
def quiz(course_id: int, drill: bool = False) -> list[dict]:
    return course.quiz(course_id, drill)


@router.get("/{course_id}/prompt")
def prompt(course_id: int) -> dict:
    return {"prompt": _checked(lambda: course.prompt(course_id))}


@router.post("/{course_id}/questions")
def add(course_id: int, payload: Pasted) -> dict:
    return _checked(lambda: course.add_pasted(course_id, payload.text))


@router.post("/{course_id}/finish")
def finish(course_id: int, payload: Answers) -> list[dict]:
    return course.finish(course_id, [a.model_dump() for a in payload.answers])
