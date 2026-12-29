"""A practice list for one topic, built only from what is saved about it."""
from __future__ import annotations

import re
from typing import Any

from ..db import connect

_TERM = re.compile(r"(?i)\b(?:is|are) (?:called|known as|referred to as|termed) (?:an? |the )?([a-z][a-z \-]{3,40}?)(?=[.,;(])")


def _from_pages(passages: list[dict[str, Any]]) -> list[str]:
    items: list[str] = []
    figures: set[str] = set()
    pages: list[str] = []
    for p in passages:
        if not p["linked"]:
            continue
        text, page = " ".join(p["text"].split()), p.get("page_or_section") or "the file"
        if re.search(r"\bExample\b", text):
            items.append(f"Work the example on {page} without looking, then compare.")
        if page not in pages:
            pages.append(page)
        for figure in re.findall(r"\bFigure (\d+)", text):
            if figure not in figures:  # one task per figure, at the first page that mentions it
                figures.add(figure)
                items.append(f"Sketch Figure {figure} ({page}) from memory and label it.")
        if re.search(r"(?i)\bsteps?\b.{0,40}(:|1\.)", text):
            items.append(f"List the steps on {page} in order from memory.")
        items += [f"Explain what “{term.strip()}” means ({page})." for term in _TERM.findall(text)]
    if pages and not items:
        items.append(f"Write the key points of {', '.join(pages[:3])} from memory, then check them.")
    return items


def build_items(topic: dict[str, Any], children: list[str], parents: list[str], passages: list[dict[str, Any]], card_count: int, notes: list[str]) -> list[str]:
    title = topic["title"]
    items = [f"Say in two sentences what {title} is, without looking."]
    if len(children) > 3:
        items.append(f"List the {len(children)} subtopics of {title} from memory, then say what each one is for.")
    else:
        items += [f"Explain how “{c}” fits into {title}." for c in children]
    items += [f"Say how {title} builds on “{p}”." for p in parents]
    items += _from_pages(passages)
    items += [n.removeprefix("Next: ") for n in notes if n.startswith("Next: ")]
    if card_count:
        items.append(f"Answer all {card_count} question cards for {title}.")
    return list(dict.fromkeys(items))[:16]


def checklist(topic_id: int, generated: list[str]) -> list[dict[str, Any]]:
    with connect() as conn:
        saved = {r["item"]: r for r in conn.execute("SELECT item, done, custom FROM practice_check WHERE topic_id=?", (topic_id,))}
    mine = [item for item, r in saved.items() if r["custom"] and item not in generated]
    return [{"item": i, "done": bool(saved[i]["done"]) if i in saved else False, "custom": i in mine} for i in generated + mine]


def set_check(topic_id: int, item: str, done: bool, custom: bool) -> None:
    item = item.strip()
    if not item:
        raise ValueError("Write the practice task first")
    with connect() as conn:
        if not conn.execute("SELECT 1 FROM topic WHERE id=?", (topic_id,)).fetchone():
            raise ValueError("Topic not found")
        conn.execute("""INSERT INTO practice_check (topic_id, item, done, custom) VALUES (?,?,?,?)
                        ON CONFLICT(topic_id, item) DO UPDATE SET done=excluded.done""", (topic_id, item, int(done), int(custom)))
        conn.commit()
