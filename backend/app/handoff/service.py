"""Package today's topics for another study app. Nothing is sent from here: you upload it yourself."""
from __future__ import annotations

import io
import tomllib
from datetime import date
from pathlib import Path
from typing import Any

from pypdf import PdfReader, PdfWriter

from ..library import passages
from ..planner import service as planner
from ..quiz import service as quiz

_CONFIG = Path(__file__).resolve().parents[3] / "config" / "apps.toml"


def _config() -> dict[str, Any]:
    return tomllib.loads(_CONFIG.read_text(encoding="utf-8"))


def apps() -> list[dict[str, str]]:
    return _config()["apps"]


def _pages(topic_id: int, cap: int) -> list[dict[str, Any]]:
    return [{**p, "page_to": min(p["page_to"], p["page_from"] + cap - 1)}
            for p in passages.topic_pages(topic_id) if p["path"].lower().endswith(".pdf") and Path(p["path"]).is_file()]


def pack(topic_id: int | None = None, day: date | None = None) -> dict[str, Any]:
    """One topic, or today's, with the steps that suit what you are doing with them."""
    cfg = _config()
    if topic_id:
        material = quiz.get_material(topic_id)
        chosen = [(topic_id, material["topic"]["title"], "recall" if material["progress"] else "learn")]
    else:
        planned = planner.list_activities((day or date.today()).isoformat())
        chosen = list({a["topic_id"]: (a["topic_id"], a["topic_title"], a["type"]) for a in planned if a["topic_id"]}.values())
    topics = [{"id": i, "title": title, "activity": activity,
               "pages": [{"file": p["title"], "from": p["page_from"], "to": p["page_to"]} for p in _pages(i, cfg["max_pages_per_topic"])]}
              for i, title, activity in chosen]
    steps = cfg["steps"].get(topics[0]["activity"], cfg["steps"]["do"]) if topics else []
    return {"topics": topics, "steps": steps, "make": cfg["make"], "apps": cfg["apps"]}


def pages_pdf(topic_ids: list[int]) -> bytes:
    """Only the pages these topics came from, each page once."""
    cap = _config()["max_pages_per_topic"]
    writer = PdfWriter()
    readers: dict[str, PdfReader] = {}
    done: set[tuple[str, int]] = set()
    for topic_id in topic_ids:
        for p in _pages(topic_id, cap):
            reader = readers.setdefault(p["path"], PdfReader(p["path"]))
            for number in range(p["page_from"], min(p["page_to"], len(reader.pages)) + 1):
                if (p["path"], number) not in done:
                    done.add((p["path"], number))
                    writer.add_page(reader.pages[number - 1])
    if not done:
        raise ValueError("None of these topics has PDF pages. Download the notes file instead.")
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def notes_md(topic_ids: list[int]) -> str:
    """Your saved notes, and file text for topics that have no PDF pages."""
    parts = ["# Study notes"]
    for topic_id in topic_ids:
        material = quiz.get_material(topic_id)
        parts.append(f"\n## {material['topic']['title']}")
        parts += [f"- {n['text']}" for n in material["notes"]]
        parts += [f"- Q: {c['question']}\n  A: {c['answer']}" for c in material["questions"]]
        if not passages.topic_pages(topic_id):
            parts += [f"\n{p['title']}, {p['page_or_section']}:\n{p['text']}" for p in material["passages"] if p["linked"]]
    return "\n".join(parts) + "\n"
