from __future__ import annotations

from datetime import date, timedelta
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from ..tree import guide
from ..tree import service as tree_service
from . import service, timetable
from .config import load_learner_config

router = APIRouter(prefix="/api/planner", tags=["planner"])


class PlanRequest(BaseModel):
    minutes_available: int | None = None
    stage: str | None = None
    date: str | None = None


class CustomActivityRequest(BaseModel):
    date: str | None = None
    minutes: int = 20
    reason: str
    type: str = "do"
    topic_id: int | None = None


def _minutes(minutes_available: int | None, stage: str | None) -> int:
    cfg = load_learner_config()
    if minutes_available and minutes_available > 0:
        return int(minutes_available)
    if stage and stage in cfg.session_minutes:
        return int(cfg.session_minutes[stage])
    stages = {"Kindergarten": "lower_primary", "Primary school": "upper_primary", "Junior high": "junior_high", "Senior high": "senior_high", "University": "university"}
    return int(cfg.session_minutes.get(stages.get(guide.level(), "senior_high"), 40))


def _today(value: str | None) -> date:
    return date.fromisoformat(value) if value else date.today()


def _day(d: date, mins: int, items: list) -> dict:
    out = {"date": d.isoformat(), "minutes_available": mins, "items": items, "timetable": timetable.active(), "managed": timetable.managed()}
    if out["managed"]:
        out.update(timetable.status(d))
    if out["timetable"]:
        out["minutes_available"] = sum(s["minutes"] for s in timetable.today_slots(d))
    return out


class Slot(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start: str
    minutes: int = Field(ge=10, le=600)
    course_id: int | None = None
    topic_id: int | None = None


class Settings(BaseModel):
    subjects_per_day: int
    research_per_day: int
    topics_per_course: int
    accept_by: str


class Timetable(BaseModel):
    slots: list[Slot] = Field(max_length=100)
    settings: Settings


class CourseTest(BaseModel):
    course_id: int
    date: str


def _checked(work) -> None:
    try:
        work()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/timetable")
def get_timetable() -> dict:
    topics = tree_service.list_topics()
    return {"slots": timetable.slots(), "settings": timetable.settings(), "tests": timetable.tests(date.today()),
            "courses": [{"id": c["id"], "title": c["title"]} for c in tree_service.list_courses() if c["status"] == "active"],
            "research": [{"id": t["id"], "title": t["title"]} for t in topics if t["kind"] == "research"]}


@router.put("/timetable")
def put_timetable(payload: Timetable) -> dict:
    _checked(lambda: timetable.save([s.model_dump() for s in payload.slots], payload.settings.model_dump()))
    today = date.today()
    # a suggestion you have not accepted yet follows the new timetable
    if timetable.offered(today) and not timetable.status(today)["accepted"]:
        service.refresh(today)
    return get_timetable()


@router.post("/tests")
def post_test(payload: CourseTest) -> dict:
    _checked(lambda: timetable.add_test(payload.course_id, payload.date))
    return get_timetable()


@router.delete("/tests/{test_id}")
def delete_test(test_id: int) -> dict:
    timetable.remove_test(test_id)
    return get_timetable()


class Replan(BaseModel):
    minutes: int = Field(ge=0, le=900)


@router.post("/replan")
def replan(payload: Replan) -> dict:
    d = date.today()
    try:
        items = service.replan(d, payload.minutes)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return _day(d, payload.minutes, items)


@router.post("/accept")
def accept() -> dict:
    timetable.accept(date.today())
    return {"accepted": True}


@router.get("/today")
def today(minutes_available: int | None = None, stage: str | None = None, date: str | None = None) -> dict:
    d = _today(date)
    mins = _minutes(minutes_available, stage)
    items = service.get_or_create_today_plan(d, mins)
    return _day(d, mins, items)


@router.get("/history")
def history(days: int = Query(default=119, ge=1, le=400)) -> list[dict]:
    return service.done_history(date.today() - timedelta(days=days - 1))


@router.post("/reshuffle")
def reshuffle(payload: PlanRequest) -> dict:
    d = _today(payload.date)
    mins = _minutes(payload.minutes_available, payload.stage)
    try:
        items = service.reshuffle_today_plan(d, mins)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return _day(d, mins, items)


@router.post("/activities/{activity_id}/done")
def mark_done(activity_id: int, minutes: int | None = Query(None, ge=1, le=600)) -> dict:
    row = service.mark_done(activity_id, minutes)
    if not row:
        raise HTTPException(status_code=404, detail="Activity not found")
    return row


@router.delete("/activities/{activity_id}", status_code=204)
def remove(activity_id: int) -> None:
    service.remove_picked(activity_id)


@router.post("/activities/custom", status_code=201)
def add_custom(payload: CustomActivityRequest) -> dict:
    d = _today(payload.date).isoformat()
    try:
        return service.add_custom_activity(d, payload.minutes, payload.reason, payload.type, payload.topic_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

