from __future__ import annotations

import shutil
import tempfile
from pathlib import Path
from typing import Any, Callable

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool

from . import service

router = APIRouter(prefix="/api/backup", tags=["backup"])


class Export(BaseModel):
    preferences: dict[str, str] = {}


@router.post("/export")
def export(payload: Export) -> FileResponse:
    path, name = service.export(payload.preferences)
    cleanup = BackgroundTask(shutil.rmtree, path.parent, ignore_errors=True)
    return FileResponse(path, media_type="application/zip", filename=name, background=cleanup)


async def _with_upload(request: Request, work: Callable[[Path], dict[str, Any]]) -> dict[str, Any]:
    # Only a zip content type is accepted: other websites cannot send that here without permission.
    if request.headers.get("content-type", "").split(";")[0] != "application/zip":
        raise HTTPException(status_code=415, detail="Send the backup zip file.")
    with tempfile.TemporaryDirectory() as folder:
        upload = Path(folder) / "upload.zip"
        size = 0
        with upload.open("wb") as out:
            async for chunk in request.stream():
                size += len(chunk)
                if size > service.max_bytes():
                    raise HTTPException(status_code=413, detail="That file is too big.")
                out.write(chunk)
        try:
            return await run_in_threadpool(work, upload)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))


@router.post("/check")
async def check(request: Request) -> dict:
    return await _with_upload(request, service.check)


@router.post("/restore")
async def restore(request: Request) -> dict:
    return await _with_upload(request, service.restore)
