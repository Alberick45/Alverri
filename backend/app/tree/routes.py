from __future__ import annotations

from typing import Literal

from datetime import date

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from ..library import outline
from ..planner import service as planner
from . import curriculum_import, enrol, from_file, guide, organise, service, similar, sorting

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


class Pair(BaseModel):
    kind: Literal["course", "topic"]
    keep: int
    drop: int


@router.get("/similar")
def find_similar() -> dict:
    return similar.find()


@router.post("/similar/merge")
def merge_similar(payload: Pair) -> dict:
    try:
        return {"backup": similar.merge(payload.kind, payload.keep, payload.drop)}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/similar/different")
def keep_both(payload: Pair) -> dict:
    similar.not_same(payload.kind, payload.keep, payload.drop)
    return {"status": "saved"}


class SchoolClass(BaseModel):
    level: str
    grade: str = ""
    programme: str = ""
    university: str = ""


class Kept(BaseModel):
    id: int
    credits: float = 0


class Enrol(BaseModel):
    keep: list[Kept]
    add: str = Field("", max_length=8000)


class Break(BaseModel):
    on: bool
    until: str = ""


@router.get("/welcome")
def welcomed() -> dict:
    return {"done": guide.profile("welcomed") == "1"}


@router.post("/welcome")
def finish_welcome(again: bool = False) -> dict:
    guide.set_profile("welcomed", "" if again else "1")
    return {"done": not again}


@router.get("/school")
def my_school() -> dict:
    return enrol.view()


@router.put("/school/class")
def my_class(payload: SchoolClass) -> dict:
    try:
        enrol.set_class(payload.level, payload.grade, payload.programme, payload.university)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return enrol.view()


@router.put("/school/courses")
def my_courses(payload: Enrol) -> dict:
    result = enrol.confirm([k.model_dump() for k in payload.keep], payload.add)
    planner.refresh(date.today())
    return {**enrol.view(), **result}


@router.put("/school/break")
def my_break(payload: Break) -> dict:
    try:
        enrol.set_break(payload.on, payload.until)
        planner.refresh(date.today())
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return enrol.view()


@router.post("/school/curriculum")
async def add_curriculum(request: Request) -> dict:
    # not a type a web page can send across sites without permission
    if request.headers.get("content-type") != "application/octet-stream":
        raise HTTPException(status_code=415, detail="Send the file as application/octet-stream")
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > 5 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="That file is over 5 MB")
    try:
        return curriculum_import.add(bytes(data))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/courses")
def list_courses(include_hidden: bool = False) -> list[dict]:
    return service.list_courses(include_hidden=include_hidden)


@router.post("/courses", status_code=201)
def create_course(payload: CourseCreate) -> dict:
    try:
        course = service.create_course(payload.title, payload.credits)
        sorting.keep(course["id"])
        return course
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


class Rename(BaseModel):
    title: str


@router.patch("/topics/{topic_id}/title")
def rename_topic(topic_id: int, payload: Rename) -> dict:
    try:
        return service.rename_topic(topic_id, payload.title)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/topics/{topic_id}/status")
def set_topic_status(topic_id: int, payload: StatusUpdate) -> dict:
    try:
        return service.set_topic_status(topic_id, payload.status)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


class FromFile(BaseModel):
    course_id: int | None = None
    entries: list[dict]


@router.get("/from-file/{resource_id}")
def preview_from_file(resource_id: int) -> dict:
    try:
        data = outline.read_outline(resource_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    known = from_file.existing_names()
    for e in data["entries"]:
        e["exists"] = from_file.norm_topic_name(e["title"]) in known
    return data


@router.post("/from-file/{resource_id}", status_code=201)
def add_from_file(resource_id: int, payload: FromFile) -> dict:
    try:
        return from_file.add_from_file(resource_id, payload.course_id, payload.entries)
    except (ValueError, KeyError) as e:
        raise HTTPException(status_code=400, detail=str(e))


class Organise(BaseModel):
    groups: list[dict]


@router.get("/organise")
def organise_preview() -> dict:
    return {"groups": organise.pending(), "status": organise.status()}


@router.get("/organise/status")
def organise_status() -> dict:
    return organise.status()


@router.post("/organise", status_code=202)
def organise_start(payload: Organise) -> dict:
    return organise.start_groups(payload.groups)


@router.post("/organise/known", status_code=202)
def organise_known() -> dict:
    return organise.start_known()


@router.post("/organise/linked", status_code=202)
def organise_linked(course_id: int, resource_id: int) -> dict:
    organise.read_linked(course_id, resource_id)
    return organise.status()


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
