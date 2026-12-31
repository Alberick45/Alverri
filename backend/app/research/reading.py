"""Make saved findings easy to read: headings, a title, a preview and keywords. Stored text never changes."""
from __future__ import annotations

import math
import re
from collections import Counter
from typing import Any

from . import helpers

_MARKDOWN = re.compile(r"^(#{1,4} |```|\$\$)", re.MULTILINE)
_FILE = re.compile(r"(?:Attached|File saved in your Alverri files folder): ((?:research|research-vault)/[^\n]+?)\s*(?:\n|$)")
_WORD = re.compile(r"[a-z][a-z'-]{2,}")


def _collapse_letters(lines: list[str]) -> list[str]:
    """Copied formulas often arrive as one character per line: join those runs."""
    out: list[str] = []
    run: list[str] = []
    for line in [*lines, None]:
        if line is not None and len(line.strip()) == 1 and line.strip() not in "-*•":
            run.append(line.strip())
            continue
        out.extend(["".join(run)] if len(run) > 3 else run)
        run = []
        if line is not None:
            out.append(line)
    return out


def _is_short(line: str) -> bool:
    words = line.split()
    return (3 <= len(line) <= 80 and len(words) <= 12 and (line[0].isupper() or line[0].isdigit())
            and line[-1] not in ".,:;!" and not line.startswith(("- ", "* ", "|", "$", "http")) and not re.match(r"\d+[.)] ", line))


def _separate(lines: list[str]) -> list[str]:
    """Put a heading line on its own when its paragraph starts on the very next line."""
    out: list[str] = []
    for i, line in enumerate(lines):
        before = lines[i - 1].strip() if i else ""
        after = lines[i + 1].strip() if i + 1 < len(lines) else ""
        if _is_short(line.strip()) and len(after) >= 90 and (not before or before[-1] in ".!?:"):
            out += ["", line.strip(), ""]
        else:
            out.append(line)
    return out


def tidy(text: str) -> str:
    """Give plain pasted articles headings and lists. Text that already has markdown is left alone."""
    if _MARKDOWN.search(text):
        return text
    lines = _separate(_collapse_letters(text.replace("\r\n", "\n").split("\n")))
    blocks = [b.strip() for b in re.split(r"\n\s*\n", "\n".join(lines)) if b.strip()]
    short = ["\n" not in b and _is_short(b) for b in blocks]
    out: list[str] = []
    i = 0
    while i < len(blocks):
        end = i
        while end < len(blocks) and short[end]:
            end += 1
        if end - i >= 3:  # several short lines together are a list
            out.append("\n".join(f"- {b}" for b in blocks[i:end]))
            i = end
            continue
        block = blocks[i]
        if short[i] and i + 1 < len(blocks):
            block = f"### {block}"
        else:  # "Term: what it means"
            block = re.sub(r"(?m)^([A-Z][^:\n.]{2,40}):(?= \S.{30,})", r"**\1:**", block)
        out.append(block)
        i += 1
    return "\n\n".join(out)


def _plain(text: str) -> str:
    return " ".join(re.sub(r"[#*`$>|_]+", " ", text).split())


def _title(text: str) -> str:
    first = _plain(text.strip().split("\n", 1)[0])
    if len(first) <= 90:
        return first or "Finding"
    sentence = re.split(r"(?<=[.!?])\s", first, maxsplit=1)[0]
    return sentence if len(sentence) <= 90 else sentence[:90].rsplit(" ", 1)[0] + " …"


def _after_title(body: str, title: str) -> str:
    """The reader already shows the title, so a first line that only repeats it is left out."""
    first, _, rest = body.partition("\n")
    return rest.lstrip() if rest.strip() and _plain(first) == title else body


def _terms(text: str, common: set[str]) -> Counter:
    words = [w.strip("'-") for w in _WORD.findall(text.lower())]
    known = set(words)
    words = [w[:-1] if w.endswith("s") and w[:-1] in known else w for w in words]
    found = Counter(w for w in words if len(w) > 2 and w not in common)
    pairs = Counter(f"{a} {b}" for a, b in zip(words, words[1:]) if a not in common and b not in common and a != b)
    found.update({p: n * 2 for p, n in pairs.items() if n >= 3})
    return found


def present(findings: list[dict[str, Any]]) -> list[dict[str, Any]]:
    cfg = helpers.settings()
    common = set(cfg["common_words"].split())
    size, keep = cfg["preview_chars"], cfg["keywords_per_finding"]
    cleaned = []
    for f in findings:
        place = _FILE.search(f["text"])
        cleaned.append((f, place.group(1) if place else "", _FILE.sub("", f["text"]).strip()))
    counts = [_terms(body, common) for _, _, body in cleaned]
    spread = Counter(t for c in counts for t in c)
    out = []
    for (f, place, body), terms in zip(cleaned, counts):
        score = {t: n * math.log(1 + len(counts) / spread[t]) for t, n in terms.items() if n > 1 or len(terms) < 40}
        name = place.rsplit("/", 1)[-1]
        rest = _plain(body)
        title = _title(body) if body else name
        if rest.startswith(title.rstrip(" …")):
            rest = rest[len(title.rstrip(" …")):].strip()
        out.append({**f, "title": title, "preview": rest[:size], "shown": tidy(_after_title(body, title)), "file": place,
                    "minutes": max(1, round(len(body.split()) / cfg["words_per_minute"])),
                    "keywords": sorted(score, key=lambda t: (-score[t], t))[:keep]})
    return out
