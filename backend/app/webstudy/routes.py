from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from .. import db
from . import service, sources, worker

router = APIRouter(prefix="/api/web", tags=["web lessons"])


class Switch(BaseModel):
    enabled: bool


@router.get("/status")
def status() -> dict:
    mine = worker.state["who"] == db.profile.get()  # another profile's topic is not shown
    return {**service.overview(), "offline": worker.state["offline"], "now": worker.state["now"] if mine else ""}


@router.put("/enabled")
def switch(payload: Switch) -> dict:
    service.set_enabled(payload.enabled)
    worker.wake()
    return status()


@router.get("/lessons/{topic_id}")
def lessons(topic_id: int) -> list[dict]:
    return service.lessons(topic_id)


@router.post("/lessons/{topic_id}/fetch")
def fetch(topic_id: int) -> dict:
    try:
        return {"added": service.study_topic(topic_id)}
    except sources.Busy as busy:
        raise HTTPException(status_code=429, detail=f"A site asked us to slow down. What arrived was saved; try again in {busy.wait} seconds or more.")
    except sources.Offline:
        raise HTTPException(status_code=503, detail="No internet just now. Saved lessons still work.")
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/lessons/{topic_id}/repair")
def repair(topic_id: int) -> dict:
    try:
        return {"changed": service.repair_topic(topic_id)}
    except (OSError, ValueError):  # no internet, or a site asking us to wait
        raise HTTPException(status_code=503, detail="The site could not be reached just now. Try again later.")


@router.delete("/lessons/item/{lesson_id}", status_code=204)
def remove(lesson_id: int) -> None:
    service.hide(lesson_id)
