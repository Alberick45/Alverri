"""The quiet background loop: one topic at a time while the app is running."""
from __future__ import annotations

import logging
import threading

from .. import profiles
from .. import db
from . import service, sources
from .config import load

_stop = threading.Event()
_wake = threading.Event()
state = {"now": "", "offline": False, "who": ""}


def _turn() -> int:
    """One topic for the first profile that has one waiting. Returns how long to rest, in seconds."""
    for person in profiles.all_profiles():
        with profiles.use(person["id"]):
            rest = _one()
        if rest is not None:
            return rest
    return load()["idle_seconds"]


def _one() -> int | None:
    cfg = load()
    if not service.enabled():
        return None
    try:  # lessons saved by an older page reader are put right first
        if service.repair() >= 0:
            return cfg["pause_seconds"]
    except (OSError, ValueError):
        return cfg["offline_seconds"]
    topic = service.next_topic()
    if not topic:
        return None
    state.update(now=topic["title"], who=db.profile.get())
    try:
        service.study(topic)
        state["offline"] = False
    except sources.Busy as busy:
        return max(busy.wait, cfg["pause_seconds"])
    except sources.Offline:
        state["offline"] = True
        return cfg["offline_seconds"]
    except Exception:  # one odd page must not stop the loop
        logging.getLogger(__name__).exception("Could not fetch lessons for topic %s", topic["id"])
        service.give_up(topic["id"])
    finally:
        state["now"] = ""
    return cfg["pause_seconds"]


def _run() -> None:
    while not _stop.is_set():
        try:
            rest = _turn()
        except Exception:
            logging.getLogger(__name__).exception("Background lessons paused")
            rest = 60
        _wake.wait(rest)
        _wake.clear()


def start() -> None:
    _stop.clear()
    threading.Thread(target=_run, name="alverri-webstudy", daemon=True).start()


def stop() -> None:
    _stop.set()
    _wake.set()


def wake() -> None:
    _wake.set()
