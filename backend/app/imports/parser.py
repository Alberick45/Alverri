from __future__ import annotations

import hashlib
import re
from typing import Any

PROMPT_TEMPLATE = """I am moving my {use} work into my learning app, Alverri. Cover {scope}. Focus: {topic}. List everything you can see about topics I have learned or worked on, from this chat and any memory or past chats you can actually access. Do not invent anything, including links. Leave out personal, health, money and other private details.

I learn from this, so I want all of it, not one idea per topic. List every topic and subtopic, including small ones, and give each in full detail with no limit on lines: what it is, how it works, the steps or method, worked examples, code and formulas, common mistakes, and how it connects to other topics. Treat each subtopic as its own topic and name its parent.

Include the problems I debugged: the error message, the cause, what was tried, the fix and the code before and after. Include every description and explanation you gave me, not just headings.

In your first reply, say which sources you could see, give a numbered list of every topic and subtopic, then write the first topic in full in that same reply. After that send one or two full topics per reply. A list of names on its own is not an answer. End each reply with CONTINUE NEEDED and the line "Type continue for the next topic", or ALL DONE on the last.

For LINKS, give the links that appeared in our chats. You may add an official documentation page only if you are sure of the address; start its reason with "suggested:".

Use exactly this format for each topic, keeping the ## and ### marks. Put code inside ``` fences. Write as many NOTES and QUESTIONS as the topic needs (at least five questions).

## TOPIC: name
PARENTS: broader topics, comma separated
LEVEL: beginner, developing or confident
SUMMARY: two to four sentences
NOTES:
- one idea per line, including examples and code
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


LABELS = "PARENTS|LEVEL|SUMMARY|NOTES|LINKS|QUESTIONS|NEXT|RESEARCH"
# chat apps drop the ## marks when text is selected, and some add bold
TOPIC_RE = re.compile(r"(?im)^[ \t]*(?:#{1,6}[ \t]*)?(?:\*\*)?TOPIC[ \t]*:(?:\*\*)?[ \t]*(.+?)[ \t]*(?:\*\*)?[ \t]*$")
END_RE = re.compile(r"(?im)^[ \t]*(?:#{1,6}[ \t]*)?(?:\*\*)?END[ \t]+TOPIC(?:\*\*)?[ \t]*$")


def has_topic_blocks(text: str) -> bool:
    return bool(TOPIC_RE.search(text or ""))


def _split_sections(block: str) -> dict[str, str]:
    pattern = rf"(?im)^[ \t]*(?:#{{1,6}}[ \t]*)?(?:\*\*)?({LABELS})[ \t]*(?:\*\*)?:(?:\*\*)?[ \t]*"
    matches = list(re.finditer(pattern, block))
    out: dict[str, str] = {}
    for i, m in enumerate(matches):
        end = matches[i + 1].start() if i + 1 < len(matches) else len(block)
        out[m.group(1).upper()] = block[m.end():end].strip("\n")
    return out


def _lines(value: str) -> list[str]:
    """One item per bullet. Code fences and indented lines stay with their item."""
    items: list[str] = []
    fenced = False
    for raw in (value or "").splitlines():
        line = raw.strip()
        is_fence = line.startswith("```")
        indented = raw[:2] == "  " and not re.match(r"[-*•]\s|\d+[.)]\s", line)
        if items and (fenced or is_fence or indented):
            items[-1] += "\n" + raw.rstrip()
        elif line and line.lower().lstrip("-*• ") not in {"none", "n/a", "na", "continue needed", "all done", "continue", "---"}:
            items.append(re.sub(r"^(?:[-*•]\s*|\d+[.)]\s+)", "", line))
        if is_fence:
            fenced = not fenced
    return [i.strip() for i in items if i.strip()]


def _parse_links(value: str) -> list[dict[str, str]]:
    out = []
    for line in _lines(value):
        if "|" in line:
            url, why = line.split("|", 1)
        else:
            url, why = line, ""
        md = re.match(r"\s*\[[^\]]*\]\((\S+?)\)", url)
        url = (md.group(1) if md else url).strip()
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


# the back-and-forth of getting a long answer: your "continue" and the AI's prompts for it
CHATTER_RE = re.compile(r"(?i)^(?:\*\*)?(?:continue needed|all done|continue|type\W+continue\W+.*|continue\. write each topic in full.*?)[.!]?(?:\*\*)?$")


def _drop_chatter(text: str) -> str:
    kept, fenced = [], False
    for line in text.split("\n"):
        if line.strip().startswith("```"):
            fenced = not fenced
        if fenced or not CHATTER_RE.match(line.rstrip()):  # indented or fenced "continue" is code
            kept.append(line)
    return "\n".join(kept)


def parse_sorted_text(text: str) -> dict[str, Any]:
    raw = (text or "").replace("\r\n", "\n").replace("\r", "\n")
    raw = _drop_chatter(raw)
    warnings: list[str] = []
    topics: list[dict[str, Any]] = []
    # ignore preamble before first topic
    starts = [m for m in TOPIC_RE.finditer(raw) if m.group(1).strip().lower() != "name"]  # "name" is the prompt template
    for i, m in enumerate(starts):
        name = m.group(1).strip()
        if len(name) > 200:
            warnings.append(f"Skipped a topic whose name is over 200 characters (it starts '{name[:60]}'). Check the line breaks in your paste.")
            continue
        body_end = starts[i + 1].start() if i + 1 < len(starts) else len(raw)
        segment = raw[m.end():body_end]
        end_match = END_RE.search(segment)
        cut_off = False
        if end_match:
            segment = segment[:end_match.start()]
        elif i == len(starts) - 1:
            cut_off = True
            warnings.append(f"Topic '{name}' is cut off (missing END TOPIC).")
        else:
            warnings.append(f"Topic '{name}' is missing END TOPIC; used text until next topic.")
        sections = _split_sections(segment)
        parents = [p.strip() for p in re.split(r",|;", sections.get("PARENTS", "")) if p.strip() and p.strip().lower() not in {"none", "n/a"}]
        level = re.search(r"beginner|developing|confident", sections.get("LEVEL", "").lower())
        notes = _lines(sections.get("NOTES", ""))
        notes += [f"Next: {n}" for n in _lines(sections.get("NEXT", ""))]
        topics.append({
            "name": name,
            "norm": norm_topic_name(name),
            "parents": parents,
            "level": level.group(0) if level else "developing",
            "summary": sections.get("SUMMARY", "").strip(),
            "notes": notes,
            "links": _parse_links(sections.get("LINKS", "")),
            "questions": _parse_questions(sections.get("QUESTIONS", "")),
            "research": _parse_research(sections.get("RESEARCH", "")),
            "cut_off": cut_off,
        })
    ends = list(END_RE.finditer(raw))
    if starts and ends:
        tail = re.sub(r"(?im)^\W*(continue needed|all done|continue)\W*$", "", raw[ends[-1].end():]).strip()
        if tail and ends[-1].end() > starts[-1].start():
            warnings.append("Some trailing text was not inside a topic block and was not imported.")
    elif not starts and raw.strip():
        warnings.append("No sorted topic blocks found. Use the prompt result, or switch to raw conversation import.")
    return {"topics": topics, "warnings": warnings, "format": "sorted"}
