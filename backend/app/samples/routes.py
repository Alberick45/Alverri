from __future__ import annotations

from fastapi import APIRouter

from . import service

router = APIRouter(prefix="/api/samples", tags=["samples"])


@router.get("/{topic_id}")
def samples(topic_id: int) -> list[dict]:
    return service.for_topic(topic_id)
