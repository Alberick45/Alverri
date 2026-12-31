from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..library.picker import pick_file
from . import service

router = APIRouter(prefix="/api/vault", tags=["vault"])


class VaultFile(BaseModel):
    path: str


class VaultApply(VaultFile):
    item_ids: list[str]


def _checked(work):
    try:
        return work()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/pick")
def pick() -> dict:
    return {"path": pick_file("Research Vault (*.json;*.zip)|*.json;*.zip")}


@router.post("/preview")
def preview(payload: VaultFile) -> list[dict]:
    return _checked(lambda: service.preview(payload.path))


@router.post("/apply", status_code=201)
def apply(payload: VaultApply) -> dict:
    return _checked(lambda: service.apply(payload.path, payload.item_ids))
