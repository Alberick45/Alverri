"""What a course involves: its outline from your topics, plus a summary you bring back from an AI."""
from __future__ import annotations

import json
import tomllib
from datetime import date
from pathlib import Path
from typing import Any

from ..db import connect
from . import service

_CONFIG = Path(__file__).resolve().parents[3] / "config" / "learner.toml"


def _config() -> dict[str, Any]:
    return tomllib.loads(_CONFIG.read_text(encoding="utf-8"))["course_guide"]


def level() -> str:
    with connect() as conn:
        row = conn.execute("SELECT value FROM learner_profile WHERE key='level'").fetchone()
    return row["value"] if row else _config()["default_level"]


def set_level(value: str) -> None:
    if value not in _config()["levels"]:
        raise ValueError("Choose one of the listed levels")
    with connect() as conn:
        conn.execute("INSERT INTO learner_profile (key, value) VALUES ('level', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (value,))
        conn.commit()


def profile(key: str) -> str:
    with connect() as conn:
        row = conn.execute("SELECT value FROM learner_profile WHERE key=?", (key,)).fetchone()
    return row["value"] if row else ""


def set_profile(key: str, value: str) -> None:
    with connect() as conn:
        conn.execute("INSERT INTO learner_profile (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (key, value))
        conn.commit()


def on_break() -> bool:
    """A break with an end date finishes by itself."""
    until = profile("break_until")
    return profile("break") == "1" and (not until or date.today().isoformat() < until)


def current() -> set[int] | None:
    """The courses of this term, once you have saved them; None until then."""
    saved = profile("current")
    return {int(i) for i in json.loads(saved)} if saved else None


def outline(course_id: int) -> list[dict[str, Any]]:
    """Main topics with their subtopics, from the knowledge tree."""
    data = service.get_tree()
    hidden = {t["id"] for t in data["hidden"]}
    mine = {t["id"]: t for t in data["topics"] if t["course_id"] == course_id and t["id"] not in hidden}
    links = [(l["parent_id"], l["child_id"]) for l in data["links"] if l["parent_id"] in mine and l["child_id"] in mine]
    below = {child for _, child in links}
    return [{"title": t["title"], "parts": [mine[c]["title"] for p, c in links if p == i]} for i, t in mine.items() if i not in below]


def view(course_id: int) -> dict[str, Any]:
    with connect() as conn:
        row = conn.execute("SELECT text, saved_on FROM course_summary WHERE course_id=?", (course_id,)).fetchone()
    return {"outline": outline(course_id), "summary": row["text"] if row else "", "saved_on": row["saved_on"] if row else "",
            "level": level(), "levels": _config()["levels"]}


def prompt(course_id: int, weak: list[str]) -> str:
    course = next((c for c in service.list_courses() if c["id"] == course_id), None)
    main = outline(course_id)
    if not course or not main:
        raise ValueError("That course has no topics yet")
    cfg = _config()
    names = "\n".join(f"- {t['title']}" for t in main[: cfg["topics_per_prompt"]])
    note = f"I am weakest in: {', '.join(weak)}. Spend more on how to get better at these.\n" if weak else ""
    return cfg["prompt"].format(course=course["title"], level=level(), topics=names, weak=note)


def save_summary(course_id: int, text: str) -> None:
    with connect() as conn:
        if not conn.execute("SELECT 1 FROM course WHERE id=?", (course_id,)).fetchone():
            raise ValueError("Course not found")
        if text.strip():
            conn.execute("INSERT INTO course_summary (course_id, text, saved_on) VALUES (?,?,?) ON CONFLICT(course_id) DO UPDATE SET text=excluded.text, saved_on=excluded.saved_on",
                         (course_id, text.strip(), date.today().isoformat()))
        else:
            conn.execute("DELETE FROM course_summary WHERE course_id=?", (course_id,))
        conn.commit()
