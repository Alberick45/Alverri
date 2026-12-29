from __future__ import annotations

import re
import tomllib
from functools import lru_cache
from pathlib import Path
from typing import Any

from pypdf import PdfReader

from ..library import passages

_CONFIG = Path(__file__).resolve().parents[3] / "config" / "samples.toml"

# a heading on its own line, or followed by a colon; "problems. Models are..." mid-sentence is not one
_START = re.compile(r"^\s*((?:worked )?example|problems?|exercises?|questions?|review questions|practice questions)(\s*\d+\w?)?\s*(:.*)?$", re.I)
_SOLUTION = re.compile(r"^\s*(solutions?|answers?)\b\s*:?\s*(.*)$", re.I)
_CHAPTER = re.compile(r"^\s*[A-Z][A-Z \-,&]{9,}\s*$")
# maths typed in the Symbol font comes out of a PDF as private characters
_SYMBOLS = str.maketrans({"\uf0a3": "≤", "\uf0b3": "≥", "\uf02b": "+", "\uf02d": "-", "\uf03d": "=", "\uf0b4": "×", "\uf0b8": "÷", "\uf0ae": "→", "\uf0b7": "•"})


def split(pages: list[tuple[int, str]], first: int, last: int, limit: int) -> list[dict[str, Any]]:
    """Cut page text into examples and exercises. Only ones starting between `first` and `last` are kept."""
    found: list[dict[str, Any]] = []
    block: dict[str, Any] | None = None
    part = "problem"
    for number, text in pages:
        for line in text.translate(_SYMBOLS).splitlines():
            start = _START.match(line)
            if start or _CHAPTER.match(line):
                block = None
                if start and first <= number <= last:
                    kind = "example" if "example" in start[1].lower() else "exercise"
                    block = {"kind": kind, "page": number, "problem": [(start[3] or "").lstrip(": ")], "solution": []}
                    part = "problem"
                    found.append(block)
                continue
            if block is None:
                continue
            answer = _SOLUTION.match(line)
            if answer and part == "problem":
                part, line = "solution", answer[2]
            block[part].append(line.rstrip())
    for item in found:
        for key in ("problem", "solution"):
            item[key] = re.sub(r"\n\s*\n+", "\n", "\n".join(item[key])).strip()[:limit]
    return [f for f in found if len(f["problem"]) > 30]


@lru_cache(maxsize=64)
def _read(path: str, first: int, last: int, modified: float) -> tuple[tuple[int, str], ...]:
    reader = PdfReader(path)
    return tuple((n, reader.pages[n - 1].extract_text() or "") for n in range(first, min(last, len(reader.pages)) + 1))


def for_topic(topic_id: int) -> list[dict[str, Any]]:
    cfg = tomllib.loads(_CONFIG.read_text(encoding="utf-8"))
    out: list[dict[str, Any]] = []
    for source in passages.topic_pages(topic_id):
        path = Path(source["path"])
        if path.suffix.lower() != ".pdf" or not path.is_file():
            continue
        first, last = source["page_from"], source["page_to"]
        pages = list(_read(str(path), first, last + cfg["spill_pages"], path.stat().st_mtime))
        out += [{**item, "file": source["title"]} for item in split(pages, first, last, cfg["max_chars"])]
    return out[: cfg["max_per_topic"]]
