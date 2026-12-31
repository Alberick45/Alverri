from __future__ import annotations

from . import attach
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from . import copies, folders, service
from .picker import pick_folder

router = APIRouter(prefix="/api/library", tags=["library"])


class FolderCreate(BaseModel):
    path: str = Field(min_length=1)


class LinkRequest(BaseModel):
    topic_id: int
    resource_id: int


class CourseLinkRequest(BaseModel):
    course_id: int
    resource_id: int


class StatusRequest(BaseModel):
    status: str


@router.get("/folders")
def list_folders() -> list[dict]:
    return service.list_folders()


class HiddenRequest(BaseModel):
    path: str = Field(min_length=1)
    hidden: bool


@router.get("/tree")
def folder_tree() -> dict:
    return folders.folder_tree()


@router.post("/hidden")
def set_hidden(payload: HiddenRequest) -> dict:
    try:
        folders.set_hidden(payload.path, payload.hidden)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"status": "ok"}


@router.post("/files/open")
def open_files() -> dict:
    try:
        return {"path": copies.open_files_folder()}
    except (AttributeError, OSError):
        raise HTTPException(status_code=400, detail=f"Open this folder yourself: {copies.files_root()}")


@router.post("/folders/pick")
def pick_folder_route() -> dict:
    path = pick_folder()
    if not path:
        return {"path": None, "cancelled": True}
    return {"path": path, "cancelled": False}


@router.post("/folders", status_code=201)
def add_folder(payload: FolderCreate) -> dict:
    try:
        return service.add_folder(payload.path)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/folders/{folder_id}")
def delete_folder(folder_id: int) -> dict:
    service.remove_folder(folder_id)
    return {"status": "deleted"}


@router.post("/folders/{folder_id}/index")
def index_folder(folder_id: int) -> dict:
    try:
        return service.index_folder(folder_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/folders/{folder_id}/index/start")
def start_index(folder_id: int) -> dict:
    try:
        # validate folder exists
        folders = service.list_folders()
        if not any(f["id"] == folder_id for f in folders):
            raise ValueError("Folder not found")
        return service.start_index_job(folder_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/folders/{folder_id}/index/status")
def index_status(folder_id: int) -> dict:
    status = service.get_index_status(folder_id)
    if not status:
        return {"folder_id": folder_id, "status": "idle"}
    return status


@router.get("/resources")
def list_resources(folder_id: int | None = None, include_hidden: bool = False) -> list[dict]:
    return service.list_resources(folder_id, include_hidden=include_hidden)


@router.get("/attach")
def attach_view(topic_id: int | None = None, course_id: int | None = None, search: str = Query("", max_length=200)) -> dict:
    try:
        return attach.view(topic_id, course_id, search)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/search")
def search(q: str = Query(min_length=1), topic_id: int | None = None, limit: int = 20) -> list[dict]:
    return service.search(q, topic_id=topic_id, limit=limit)


@router.post("/links", status_code=201)
def link(payload: LinkRequest) -> dict:
    try:
        service.link_resource_to_topic(payload.topic_id, payload.resource_id)
        return {"status": "linked"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/links")
def unlink(topic_id: int, resource_id: int) -> dict:
    service.unlink_resource_from_topic(topic_id, resource_id)
    return {"status": "deleted"}


@router.get("/topics/{topic_id}/resources")
def topic_resources(topic_id: int) -> list[dict]:
    return service.list_topic_resources(topic_id)


@router.get("/resources/{resource_id}/open")
def open_resource(resource_id: int):
    try:
        info = service.get_resource_file(resource_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    media = "application/pdf" if info["suffix"] == ".pdf" else "application/octet-stream"
    return FileResponse(info["path"], media_type=media, filename=info["title"], content_disposition_type="inline")


@router.patch("/resources/{resource_id}/status")
def set_resource_status(resource_id: int, payload: StatusRequest) -> dict:
    try:
        return service.set_resource_status(resource_id, payload.status)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/course-links", status_code=201)
def link_course(payload: CourseLinkRequest) -> dict:
    try:
        service.link_resource_to_course(payload.course_id, payload.resource_id)
        return {"status": "linked"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/course-links")
def unlink_course(course_id: int, resource_id: int) -> dict:
    service.unlink_resource_from_course(course_id, resource_id)
    return {"status": "deleted"}


@router.get("/courses/{course_id}/resources")
def course_resources(course_id: int) -> list[dict]:
    return service.list_course_resources(course_id)
