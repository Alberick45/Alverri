"""Sort library files into courses and read their topics, in the background."""
from __future__ import annotations

import threading
from typing import Any

from .. import profiles
from .. import db
from ..imports.parser import norm_topic_name
from ..library import outline
from ..library import service as library
from . import from_file, service, sorting
from .course_names import file_topic, guess_course, is_practice

MAX_ENTRIES = 150  # a huge textbook gives its chapters only
_lock = threading.Lock()
_states: dict[str, tuple[list[tuple[int, str, str]], dict[str, Any]]] = {}


def _state() -> tuple[list[tuple[int, str, str]], dict[str, Any]]:
    """This profile's queue of (file id, course name, file name) and its progress."""
    return _states.setdefault(db.profile.get(), ([], {"running": False, "done": 0, "total": 0, "added": 0, "current": "", "errors": []}))


def _courses() -> dict[str, int]:
    return {norm_topic_name(c["title"]): c["id"] for c in service.list_courses(include_hidden=True) if c["status"] != "deleted"}


def pending() -> list[dict[str, Any]]:
    """Files not yet in any course, grouped by the course their folders suggest."""
    roots = [f["path"] for f in library.list_folders()]
    known = _courses()
    placed = library.filed_resource_ids()
    groups: dict[str, dict[str, Any]] = {}
    resources = library.list_resources()
    hashes = {r["hash"] for r in resources if r["id"] in placed}  # a second copy of a sorted file is done too
    for r in resources:
        if r["id"] in placed or r["hash"] in hashes:
            continue
        hashes.add(r["hash"])  # the same file saved twice is read once
        name = guess_course(r["path_or_url"], roots)
        group = groups.setdefault(norm_topic_name(name), {"name": name, "course_id": known.get(norm_topic_name(name)), "files": []})
        group["files"].append({"id": r["id"], "title": r["title"], "topics": r["ext"] == "pdf" and not is_practice(r["title"])})
    return sorted(groups.values(), key=lambda g: g["name"].lower())


def _read_one(resource_id: int, course_id: int, course: str, filename: str) -> int:
    library.link_resource_to_course(course_id, resource_id)
    if not filename.lower().endswith(".pdf") or is_practice(filename):
        return 0
    try:
        entries = outline.read_outline(resource_id)["entries"]
    except ValueError:  # no contents page: the file itself is the topic
        entries = [{"title": file_topic(filename, course), "level": 0, "page_from": 1, "page_to": outline.page_count(resource_id)}]
    if len(entries) > MAX_ENTRIES:
        entries = [e for e in entries if e["level"] == 0][:MAX_ENTRIES]
    return from_file.add_from_file(resource_id, course_id, entries)["added"]


def _work() -> None:
    _queue, _status = _state()
    while True:
        with _lock:
            if not _queue:
                _status.update(running=False, current="")
                sorting.sort_topics()
                return
            resource_id, course, filename = _queue.pop(0)
            _status["current"] = filename
        added = 0
        try:
            course_id = sorting.course_for(course) or _courses().get(norm_topic_name(course)) or sorting.new_course(course)
            added = _read_one(resource_id, course_id, course, filename)
        except Exception as e:  # one unreadable file must not stop the rest
            _status["errors"].append(f"{filename}: {e}")
        with _lock:
            _status["done"] += 1
            _status["added"] += added


def start(jobs: list[tuple[int, str, str]]) -> dict[str, Any]:
    _queue, _status = _state()
    with _lock:
        if not _status["running"]:
            _status.update(done=0, total=0, added=0, errors=[])
        waiting = {j[0] for j in _queue}
        new = [j for j in jobs if j[0] not in waiting]
        _queue.extend(new)
        _status["total"] += len(new)
        begin = bool(new) and not _status["running"]
        if begin:
            _status["running"] = True
    if begin:
        profiles.thread(_work, "alverri-organise").start()
    return status()


def status() -> dict[str, Any]:
    _, _status = _state()
    with _lock:
        return {**_status, "errors": list(_status["errors"])}


def start_groups(groups: list[dict[str, Any]]) -> dict[str, Any]:
    names = {f["id"]: f["title"] for g in pending() for f in g["files"]}
    return start([(i, str(g["name"]).strip()[:200], names[i]) for g in groups if str(g.get("name") or "").strip() for i in g["file_ids"] if i in names])


def start_known() -> dict[str, Any]:
    """New files for courses you already have need no approval."""
    return start([(f["id"], g["name"], f["title"]) for g in pending() if g["course_id"] for f in g["files"]])


def read_linked(course_id: int, resource_id: int) -> None:
    """A file you just linked to a course gets read into it."""
    course = next((c["title"] for c in service.list_courses(include_hidden=True) if c["id"] == course_id), None)
    title = next((r["title"] for r in library.list_resources(include_hidden=True) if r["id"] == resource_id), None)
    if course and title:
        start([(resource_id, course, title)])
