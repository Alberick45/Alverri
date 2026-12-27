from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from . import service
from .picker import pick_folder

router = APIRouter(prefix="/api/library", tags=["library"])


class FolderCreate(BaseModel):
    path: str = Field(min_length=1)


class LinkRequest(BaseModel):
    topic_id: int
    resource_id: int


@router.get("/folders")
def list_folders() -> list[dict]:
    return service.list_folders()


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
def list_resources(folder_id: int | None = None) -> list[dict]:
    return service.list_resources(folder_id)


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

