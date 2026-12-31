"""Questions for the one topic you are studying: a prompt to copy, and the reply pasted back as cards."""
from __future__ import annotations

import tomllib
from typing import Any

from ..imports import content
from ..library import service as library
from ..tree import guide
from ..tree import service as tree
from . import course

_CONFIG = course._CONFIG


def _topic(topic_id: int) -> dict[str, Any]:
    topic = next((t for t in tree.list_topics() if t["id"] == topic_id), None)
    if not topic:
        raise ValueError("Topic not found")
    return topic


def prompt(topic_id: int) -> str:
    topic = _topic(topic_id)
    template = tomllib.loads(_CONFIG.read_text(encoding="utf-8"))["study"]["prompt"]
    names = [r["title"] for r in library.list_topic_resources(topic_id)][:5]
    return template.format(level=guide.level(), topic=topic["title"],
                           course=f' in the course "{topic["course_title"]}"' if topic.get("course_title") else "",
                           files=f" My course materials include: {', '.join(names)}." if names else "")


def paste(topic_id: int, text: str) -> list[dict[str, Any]]:
    _topic(topic_id)
    found = course.parse(f"TOPIC: this\n{text}")
    if not found:
        raise ValueError("No questions found. Each needs a Q: line and an A: line.")
    have = {q["question"].lower() for q in content.questions_for([topic_id])}
    return [content.add_question(topic_id, q, a, "from AI, unchecked") for _, q, a in found if q.lower() not in have]
