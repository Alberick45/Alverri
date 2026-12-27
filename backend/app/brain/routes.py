from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import service

router = APIRouter(prefix="/api/brain", tags=["brain"])


class ExplanationCreate(BaseModel):
    topic_id: int
    text: str = Field(min_length=1, max_length=10000)


class HabitStatus(BaseModel):
    status: str


@router.get("/explanations")
def list_explanations(topic_id: int | None = None) -> list[dict]:
    return service.list_explanations(topic_id)


@router.post("/explanations", status_code=201)
def add_explanation(payload: ExplanationCreate) -> dict:
    try:
        return service.add_explanation(payload.topic_id, payload.text)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/habits")
def list_habits() -> list[dict]:
    return service.list_habits()


@router.post("/habits/{habit_id}/status")
def set_habit_status(habit_id: int, payload: HabitStatus) -> dict:
    try:
        return service.set_habit_status(habit_id, payload.status)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/export")
def export_all() -> dict:
    return service.export_all()
