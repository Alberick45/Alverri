from __future__ import annotations

from typing import Any
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import service

router = APIRouter(prefix="/api/models", tags=["models"])


class GenerateRequest(BaseModel):
    task: str = Field(min_length=1)
    input: dict[str, Any] = Field(default_factory=dict)


@router.get("/status")
def status() -> dict:
    return service.get_provider_status()


@router.post("/generate")
def generate(req: GenerateRequest) -> dict:
    try:
        output = service.generate(req.task, req.input)
        return {"task": req.task, "output": output}
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Model provider error: {e}")
