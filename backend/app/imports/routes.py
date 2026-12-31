from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..tree import sorting
from . import apply as saving, service

router = APIRouter(prefix="/api/imports", tags=["imports"])


class PromptRequest(BaseModel):
    ai: str = "chatgpt"
    use: str = "study"
    scope: str = "conversation"
    topic: str = ""
    include_existing: bool = False


class AnalyzeRequest(BaseModel):
    text: str = Field(min_length=1)
    use: str = "study"


class ApplyRequest(BaseModel):
    text: str
    topics: list[dict] = Field(default_factory=list)
    source_ai: str = ""
    use_type: str = "study"
    scope: str = ""
    topic_focus: str = ""
    prompt_text: str = ""
    force: bool = False


@router.post("/prompt")
def prompt(req: PromptRequest) -> dict:
    return service.prompt_payload(ai=req.ai, use=req.use, scope=req.scope, topic=req.topic, include_existing=req.include_existing)


@router.post("/analyze")
def analyze(req: AnalyzeRequest) -> dict:
    try:
        return service.analyze_text(text=req.text, use=req.use)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/apply")
def apply(req: ApplyRequest) -> dict:
    try:
        result = saving.apply_import(text=req.text, topics=req.topics, source_ai=req.source_ai, use_type=req.use_type, scope=req.scope, topic_focus=req.topic_focus, prompt_text=req.prompt_text, force=req.force)
        sorting.sort_topics()
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{batch_id}/undo")
def undo(batch_id: int) -> dict:
    try:
        return saving.undo_import(batch_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("")
def list_imports() -> list[dict]:
    return saving.latest_imports()
