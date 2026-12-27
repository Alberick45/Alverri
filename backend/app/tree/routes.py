from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import service

router = APIRouter(prefix="/api/tree", tags=["tree"])


class CourseCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    credits: float = 0


class TopicCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    kind: str
    course_id: int | None = None


class LinkCreate(BaseModel):
    parent_id: int
    child_id: int


class StatusUpdate(BaseModel):
    status: str


@router.get("")
def get_tree() -> dict:
    return service.get_tree()


@router.get("/courses")
def list_courses(include_hidden: bool = False) -> list[dict]:
    return service.list_courses(include_hidden=include_hidden)


@router.post("/courses", status_code=201)
def create_course(payload: CourseCreate) -> dict:
    try:
        return service.create_course(payload.title, payload.credits)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/courses/{course_id}/status")
def set_course_status(course_id: int, payload: StatusUpdate) -> dict:
    try:
        return service.set_course_status(course_id, payload.status)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/topics")
def list_topics() -> list[dict]:
    return service.list_topics()


@router.post("/topics", status_code=201)
def create_topic(payload: TopicCreate) -> dict:
    try:
        return service.create_topic(payload.title, payload.kind, payload.course_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/links", status_code=201)
def create_link(payload: LinkCreate) -> dict:
    try:
        return service.link_topics(payload.parent_id, payload.child_id)
    except ValueError as e:
        msg = str(e)
        status = 409 if "cycle" in msg.lower() else 400
        raise HTTPException(status_code=status, detail=msg)


@router.delete("/links")
def delete_link(parent_id: int, child_id: int) -> dict:
    service.unlink_topics(parent_id, child_id)
    return {"status": "deleted"}
