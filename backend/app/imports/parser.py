from __future__ import annotations

import hashlib
import re
from typing import Any

PROMPT_TEMPLATE = """I am moving my {use} work into my learning app, Alverri. Cover {scope}. Focus: {topic}. List everything you can see about topics I have learned or worked on, from this chat and any memory or past chats you can actually access. Do not invent anything, including links. Leave out personal, health, money and other private details.

First reply with only a numbered list of topic names, and say which sources you could see. Then give the full topics in parts, a few per reply. End each part with CONTINUE NEEDED, or ALL DONE on the last. I will type \"continue\".

Use exactly this format for each topic, in plain text:

## TOPIC: name
PARENTS: broader topics, comma separated
LEVEL: beginner, developing or confident
SUMMARY: two to four sentences
NOTES:
- one idea per line, including code or examples
LINKS:
- url | why it helps
QUESTIONS:
- Q: question | A: answer
NEXT:
- what to learn next
RESEARCH:
- question | finding | source, or leave empty
### END TOPIC
"""

AI_NAMES = {"chatgpt": "ChatGPT", "claude": "Claude", "gemini": "Gemini", "other": "another AI"}
USE_NAMES = {"study": "study", "research": "research", "both": "study and research"}


def norm_topic_name(name: str) -> str:
    s = (name or "").strip().lower()
    s = re.sub(r"[\s._-]+", " ", s)
    s = re.sub(r"[^a-z0-9 ]+", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    # simple variants
    aliases = {"reactjs": "react", "react js": "react", "react native js": "react native"}
    return aliases.get(s, s)


def raw_hash(text: str) -> str:
    return hashlib.sha256((text or "").strip().encode("utf-8")).hexdigest()


def build_prompt(*, ai: str, use: str, scope: str, topic: str, include_existing: bool, existing_topics: list[str]) -> str:
    scope_text = "this conversation only" if scope == "conversation" else "everything you can access (this conversation and any memory or past chats you can access)"
    focus = topic.strip() or "everything"
    prompt = PROMPT_TEMPLATE.format(use=USE_NAMES.get(use, "study"), scope=scope_text, topic=focus)
    if include_existing and existing_topics:
        names = ", ".join(existing_topics[:120])
        prompt += f"\n\nMy existing topics in Alverri (use the same name when it is the same topic): {names}.\n"
    return prompt


def _split_sections(block: str) -> dict[str, str]:
    labels = ["PARENTS", "LEVEL", "SUMMARY", "NOTES", "LINKS", "QUESTIONS", "NEXT", "RESEARCH"]
    pattern = r"(?im)^(?:" + "|".join(labels) + r")\s*:\s*"
    matches = list(re.finditer(pattern, block))
    out: dict[str, str] = {}
    for i, m in enumerate(matches):
        label = m.group(0).split(":", 1)[0].strip().upper()
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(block)
        out[label] = block[start:end].strip()
    return out


def _lines(value: str) -> list[str]:
    items = []
    for raw in (value or "").splitlines():
        line = raw.strip()
        if not line or line.lower() in {"none", "n/a", "na", "- none", "- n/a"}:
            continue
        line = re.sub(r"^[-*]\s*", "", line)
        line = re.sub(r"^\d+[.)]\s*", "", line)
        if line:
            items.append(line.strip())
    return items


def _parse_links(value: str) -> list[dict[str, str]]:
    out = []
    for line in _lines(value):
        if "|" in line:
            url, why = line.split("|", 1)
        else:
            url, why = line, ""
        url = url.strip()
        if not url:
            continue
        out.append({"url": url, "why": why.strip()})
    return out


def _parse_questions(value: str) -> list[dict[str, str]]:
    out = []
    for line in _lines(value):
        m = re.match(r"(?i)^Q\s*:\s*(.*?)\s*(?:\|\s*A\s*:\s*(.*))?$", line)
        if m:
            q, a = m.group(1).strip(), (m.group(2) or "").strip()
        elif "|" in line:
            q, a = [p.strip() for p in line.split("|", 1)]
            q = re.sub(r"(?i)^q\s*:\s*", "", q)
            a = re.sub(r"(?i)^a\s*:\s*", "", a)
        else:
            q, a = line, ""
        if q:
            out.append({"question": q, "answer": a})
    return out


def _parse_research(value: str) -> list[dict[str, str]]:
    out = []
    for line in _lines(value):
        parts = [p.strip() for p in line.split("|")]
        if len(parts) >= 3:
            question, finding, source = parts[0], "|".join(parts[1:-1]).strip(), parts[-1]
        elif len(parts) == 2:
            question, finding, source = parts[0], parts[1], ""
        else:
            question, finding, source = "", parts[0], ""
        if question or finding or source:
            out.append({"question": question, "finding": finding, "source": source})
    return out


def parse_sorted_text(text: str) -> dict[str, Any]:
    raw = (text or "").replace("\r\n", "\n").replace("\r", "\n")
    warnings: list[str] = []
    topics: list[dict[str, Any]] = []
    # ignore preamble before first topic
    starts = list(re.finditer(r"(?im)^##\s*TOPIC\s*:\s*(.+?)\s*$", raw))
    for i, m in enumerate(starts):
        name = m.group(1).strip()
        body_start = m.end()
        # end at next topic start by default
        body_end = starts[i + 1].start() if i + 1 < len(starts) else len(raw)
        segment = raw[body_start:body_end]
        end_match = re.search(r"(?im)^###\s*END TOPIC\s*$", segment)
        cut_off = False
        if end_match:
            segment = segment[:end_match.start()]
        else:
            # last topic may be cut off if no END TOPIC
            if i == len(starts) - 1:
                cut_off = True
                warnings.append(f"Topic '{name}' is cut off (missing END TOPIC).")
            else:
                warnings.append(f"Topic '{name}' is missing END TOPIC; used text until next topic.")
        sections = _split_sections(segment)
        parents = [p.strip() for p in re.split(r",|;", sections.get("PARENTS", "")) if p.strip() and p.strip().lower() not in {"none", "n/a"}]
        summary = sections.get("SUMMARY", "").strip()
        notes = _lines(sections.get("NOTES", ""))
        next_items = _lines(sections.get("NEXT", ""))
        for n in next_items:
            notes.append(f"Next: {n}")
        topics.append({
            "name": name,
            "norm": norm_topic_name(name),
            "parents": parents,
            "level": sections.get("LEVEL", "").strip().lower() or "developing",
            "summary": summary,
            "notes": notes,
            "links": _parse_links(sections.get("LINKS", "")),
            "questions": _parse_questions(sections.get("QUESTIONS", "")),
            "research": _parse_research(sections.get("RESEARCH", "")),
            "cut_off": cut_off,
        })
    trailing = raw[starts[-1].end():] if starts else raw
    if starts:
        # check text after last END TOPIC
        last_end = list(re.finditer(r"(?im)^###\s*END TOPIC\s*$", raw))
        if last_end:
            tail = raw[last_end[-1].end():].strip()
            if tail and not re.fullmatch(r"(?i)(continue needed|all done|continue|\s)+", tail):
                # ignore common markers; report otherwise-unparsed tail
                tail2 = re.sub(r"(?im)^(continue needed|all done)\s*$", "", tail).strip()
                if tail2:
                    warnings.append("Some trailing text was not inside a topic block and was not imported.")
    elif raw.strip():
        warnings.append("No sorted topic blocks found. Use the prompt result, or switch to raw conversation import.")
    return {"topics": topics, "warnings": warnings, "format": "sorted"}
