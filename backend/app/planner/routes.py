from __future__ import annotations

from datetime import date
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from . import service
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
    # default sensible
    return int(cfg.session_minutes.get("senior_high", 40))


def _today(value: str | None) -> date:
    return date.fromisoformat(value) if value else date.today()


@router.get("/today")
def today(minutes_available: int | None = None, stage: str | None = None, date: str | None = None) -> dict:
    d = _today(date)
    mins = _minutes(minutes_available, stage)
    items = service.get_or_create_today_plan(d, mins)
    return {"date": d.isoformat(), "minutes_available": mins, "items": items}


@router.post("/reshuffle")
def reshuffle(payload: PlanRequest) -> dict:
    d = _today(payload.date)
    mins = _minutes(payload.minutes_available, payload.stage)
    items = service.reshuffle_today_plan(d, mins)
    return {"date": d.isoformat(), "minutes_available": mins, "items": items}


@router.post("/activities/{activity_id}/done")
def mark_done(activity_id: int) -> dict:
    row = service.mark_done(activity_id)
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

