from __future__ import annotations

from contextlib import contextmanager

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from . import service, windows

router = APIRouter(prefix="/api/reminders", tags=["reminders"])


class ReminderRequest(BaseModel):
    time: str
    days: list[str]
    enabled: bool = True


@contextmanager
def _answering():
    try:
        yield
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except (OSError, RuntimeError) as e:
        raise HTTPException(status_code=502, detail=f"Windows: {e}")


def _need_windows() -> None:
    if not windows.supported():
        raise HTTPException(status_code=400, detail="Reminders and the desktop icon work on Windows only")


@router.get("")
def list_reminders() -> dict:
    return {"supported": windows.supported(), "items": service.list_reminders()}


@router.post("", status_code=201)
def add(payload: ReminderRequest) -> dict:
    _need_windows()
    with _answering():
        return service.save(payload.time, payload.days, payload.enabled)


@router.put("/{reminder_id}")
def change(reminder_id: int, payload: ReminderRequest) -> dict:
    _need_windows()
    with _answering():
        return service.save(payload.time, payload.days, payload.enabled, reminder_id)


@router.delete("/{reminder_id}", status_code=204)
def remove(reminder_id: int) -> None:
    with _answering():
        service.delete(reminder_id)


@router.post("/test")
def test() -> dict:
    _need_windows()
    with _answering():
        service.notify()
    return {"sent": True}


@router.post("/shortcut")
def shortcut() -> dict:
    _need_windows()
    with _answering():
        return {"path": windows.make_shortcut()}
