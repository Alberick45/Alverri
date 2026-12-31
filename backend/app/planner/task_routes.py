from __future__ import annotations

from datetime import date
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..tree import service as tree_service
from . import behind, service, tasks

router = APIRouter(prefix="/api/planner/tasks", tags=["planner"])


class Task(BaseModel):
    title: str = Field(max_length=200)
    kind: Literal["assignment", "project", "quiz", "goal", "extra"] = "assignment"
    due: str
    minutes: int | None = Field(None, ge=10, le=6000)
    size: Literal["small", "medium", "large"] = "medium"
    course_id: int | None = None
    topic_id: int | None = None


@router.get("")
def listing() -> dict:
    return {"tasks": tasks.open_tasks(),
            "topics": [{"id": t["id"], "title": t["title"], "course_id": t["course_id"]} for t in tree_service.list_topics()]}


@router.post("")
def create(payload: Task) -> dict:
    try:
        tasks.add(**payload.model_dump())
        service.refresh(date.today())
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return listing()


class Change(BaseModel):
    title: str = Field(max_length=200)
    due: str
    size: Literal["small", "medium", "large"] | None = None


@router.get("/needs")
def needs() -> dict:
    today = date.today()
    return {**behind.behind(today), "goals": tasks.goals(today)}


@router.put("/{task_id}")
def change(task_id: int, payload: Change) -> dict:
    try:
        tasks.change(task_id, **payload.model_dump())
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return listing()


@router.post("/{task_id}/finish")
def finish(task_id: int) -> dict:
    tasks.finish(task_id)
    return listing()
