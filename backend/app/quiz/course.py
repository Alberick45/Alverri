"""Quiz a whole course: get questions in, ask the weakest first, and record how each topic went."""
from __future__ import annotations

import random
import re
import tomllib
from pathlib import Path
from typing import Any

from ..imports import content
from ..tree import guide
from ..tree import service as tree
from . import service

_CONFIG = Path(__file__).resolve().parents[3] / "config" / "learner.toml"


def _config() -> dict[str, Any]:
    return tomllib.loads(_CONFIG.read_text(encoding="utf-8"))["course_quiz"]


def _topics(course_id: int) -> list[dict[str, Any]]:
    return [t for t in tree.list_topics() if t["course_id"] == course_id]


def overview() -> list[dict[str, Any]]:
    """Each active course: how many questions it has and which topics are weak."""
    progress = service.progress_map()
    weak_below = service.load_learner_config().struggling_below
    out = []
    for course in tree.list_courses():
        if course["status"] != "active":
            continue
        topics = _topics(course["id"])
        tested = [(t, progress[t["id"]]["mastery"]) for t in topics if t["id"] in progress and progress[t["id"]]["mastery"] is not None]
        current = guide.current()
        out.append({"id": course["id"], "title": course["title"], "current": current is None or course["id"] in current, "topics": len(topics), "ready_percent": _config()["ready_percent"],
                    "questions": len(content.questions_for([t["id"] for t in topics])),
                    "mastery": round(sum(m for _, m in tested) / len(tested)) if tested else None,
                    "weak": [{"id": t["id"], "title": t["title"], "mastery": round(m)} for t, m in sorted(tested, key=lambda x: x[1]) if m < weak_below]})
    return out


def quiz(course_id: int, drill: bool = False) -> list[dict[str, Any]]:
    """Weak topics first, then never-tested ones, one question per topic before a second."""
    progress = service.progress_map()
    topics = {t["id"]: t for t in _topics(course_id)}
    pools: dict[int, list[dict[str, Any]]] = {}
    for q in content.questions_for(list(topics)):
        pools.setdefault(q["topic_id"], []).append(q)

    def need(topic_id: int) -> tuple:
        mastery = (progress.get(topic_id) or {}).get("mastery")
        return (50 if mastery is None else mastery, random.random())

    for pool in pools.values():
        random.shuffle(pool)
    order, picked, size = sorted(pools, key=need), [], _config()["drill_questions" if drill else "questions"]
    while len(picked) < size and any(pools.values()):
        for topic_id in order:
            if pools[topic_id] and len(picked) < size:
                picked.append({**pools[topic_id].pop(), "topic_title": topics[topic_id]["title"]})
    return picked


def finish(course_id: int, answers: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Each topic asked gets one score: the share you got right."""
    topics = {t["id"]: t["title"] for t in _topics(course_id)}
    marks: dict[int, list[bool]] = {}
    for a in answers:
        if a["topic_id"] in topics:
            marks.setdefault(a["topic_id"], []).append(a["right"])
    out = []
    for topic_id, got in marks.items():
        score = 100 * sum(got) / len(got)
        service.record_attempt(topic_id, score)
        out.append({"id": topic_id, "title": topics[topic_id], "right": sum(got), "asked": len(got)})
    return sorted(out, key=lambda r: r["right"] / r["asked"])


def prompt(course_id: int) -> str:
    cfg = _config()
    course = next((c for c in tree.list_courses() if c["id"] == course_id), None)
    topics = _topics(course_id)
    if not course or not topics:
        raise ValueError("That course has no topics yet")
    counts: dict[int, int] = {}
    for q in content.questions_for([t["id"] for t in topics]):
        counts[q["topic_id"]] = counts.get(q["topic_id"], 0) + 1
    topics.sort(key=lambda t: (counts.get(t["id"], 0), t["id"]))
    names = "\n".join(f"- {t['title']}" for t in topics[: cfg["topics_per_prompt"]])
    return cfg["prompt"].format(course=course["title"], each=cfg["questions_per_topic"], topics=names, level=guide.level())


def _plain(title: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", title.lower()))


def parse(text: str) -> list[tuple[str, str, str]]:
    """(topic, question, answer) from TOPIC:/Q:/A: lines. Pasted text is only ever read as data."""
    found, topic, question, answer, part = [], "", "", "", ""

    def flush() -> None:
        if topic and question.strip() and answer.strip():
            found.append((topic, question.strip(), answer.strip()))

    for line in text.splitlines():
        match = re.match(r"^[\s*#>-]*(TOPIC|Q|A)\s*\d*\s*[:.)]\**\s*(.*)$", line, re.IGNORECASE)
        if match:
            tag, rest = match.group(1).upper(), match.group(2).strip(" *")
            if tag != "A":
                flush()
                question, answer = "", ""
            if tag == "TOPIC":
                topic, part = rest, ""
            elif tag == "Q":
                question, part = rest, "q"
            else:
                answer, part = rest, "a"
        elif part == "q":
            question += "\n" + line
        elif part == "a":
            answer += "\n" + line
    flush()
    return found


def add_pasted(course_id: int, text: str) -> dict[str, int]:
    topics = {_plain(t["title"]): t["id"] for t in _topics(course_id)}
    have = {(q["topic_id"], _plain(q["question"])) for q in content.questions_for(list(topics.values()))}
    found = parse(text)
    if not found:
        raise ValueError("No questions found. Each needs TOPIC:, Q: and A: lines.")
    added = unmatched = repeated = 0
    for topic, question, answer in found:
        topic_id = topics.get(_plain(topic))
        if not topic_id:
            unmatched += 1
        elif (topic_id, _plain(question)) in have:
            repeated += 1
        else:
            content.add_question(topic_id, question, answer, "from AI, unchecked")
            have.add((topic_id, _plain(question)))
            added += 1
    return {"added": added, "unmatched": unmatched, "repeated": repeated}
