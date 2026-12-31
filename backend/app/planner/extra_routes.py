from __future__ import annotations

import tomllib
from datetime import date, datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..tree import service as tree_service
from . import advice, interests, nowcheck, school, timetable

router = APIRouter(prefix="/api/life", tags=["planner"])


def _checked(work):
    try:
        return work()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


class Text(BaseModel):
    text: str = Field(max_length=20000)


class ClassRow(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start: str = Field(pattern=r"^\d\d:\d\d$")
    finish: str = Field(pattern=r"^\d\d:\d\d$")
    title: str = Field(max_length=120)
    course_id: int | None = None


class Classes(BaseModel):
    classes: list[ClassRow] = Field(max_length=200)


class Term(BaseModel):
    name: str = Field(max_length=120)
    start: str
    finish: str


@router.get("/school")
def get_school() -> dict:
    presets = tomllib.loads(timetable._CONFIG.read_text(encoding="utf-8")).get("term_presets", [])
    return {"classes": school.classes(), "term": school.term(), "presets": presets,
            "courses": [{"id": c["id"], "title": c["title"]} for c in tree_service.list_courses() if c["status"] == "active"]}


@router.post("/school/read")
def read_classes(payload: Text) -> dict:
    return {"classes": school.parse(payload.text)}


@router.put("/school/classes")
def put_classes(payload: Classes) -> dict:
    school.save_classes([c.model_dump() for c in payload.classes])
    return get_school()


@router.put("/school/term")
def put_term(payload: Term) -> dict:
    _checked(lambda: school.save_term(payload.name, payload.start, payload.finish))
    return get_school()


@router.get("/interests")
def get_interests() -> dict:
    return interests.view()


@router.post("/interests")
def add_interest(payload: Text) -> dict:
    _checked(lambda: interests.add(payload.text[:120]))
    return interests.view()


@router.delete("/interests/{interest_id}")
def remove_interest(interest_id: int) -> dict:
    interests.remove(interest_id)
    return interests.view()


@router.post("/interests/{interest_id}/start")
def start_interest(interest_id: int) -> dict:
    _checked(lambda: interests.start(interest_id, date.today()))
    return interests.view()


@router.post("/interests/stop")
def stop_interest(finished: bool) -> dict:
    _checked(lambda: interests.stop(finished))
    return interests.view()


@router.get("/portfolio")
def portfolio() -> dict:
    return {"prompt": _checked(interests.portfolio_prompt)}


@router.get("/advice")
def get_advice() -> dict:
    return advice.courses(date.today())


@router.post("/advice/{course_id}/fine")
def fine(course_id: int) -> dict:
    advice.im_fine(course_id, date.today())
    return advice.courses(date.today())


@router.get("/now")
def now() -> dict:
    return nowcheck.check(datetime.now())


@router.post("/not-today")
def not_today(payload: Text) -> dict:
    _checked(lambda: nowcheck.not_today(payload.text, datetime.now()))
    return {"status": "saved"}
