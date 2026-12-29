"""Read a file's own chapters and sections: PDF bookmarks, else its printed contents pages."""
from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path
from typing import Any

from pypdf import PdfReader

from ..db import connect

_CHAPTER = re.compile(r"(?i)^(?:chapter|unit|module|part)\s+[\w]+\s*[:.\-–]?\s*(.+)$")
_ENTRY = re.compile(r"^(?P<title>.*?[A-Za-z].*?)[\s.·…]{1,}(?P<page>\d{1,4})$")
_NUMBERED = re.compile(r"^(\d+(?:\.\d+)+)\.?\s+")


def _key(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", text.lower())


def _tidy(title: str) -> str:
    title = re.sub(r"\s+", " ", title).strip(" .:-–")
    return title.title() if title.isupper() else title


def _contents_pages(pages: list[str]) -> list[int]:
    for start, text in enumerate(pages[:30]):
        if re.search(r"(?im)^\s*(table of )?contents\s*$", text):
            found = [start]
            for i in range(start + 1, min(start + 10, len(pages))):
                if sum(bool(_ENTRY.match(line.strip())) for line in pages[i].splitlines()) < 3:
                    break
                found.append(i)
            return found
    return []


def parse_contents(pages: list[str]) -> list[dict[str, Any]]:
    """Entries from the printed contents: level 0 = chapter, 1 = section. Pages are real PDF pages."""
    contents = _contents_pages(pages)
    entries: list[dict[str, Any]] = []
    chapters = False
    for i in contents:
        for line in (x.strip() for x in pages[i].splitlines()):
            chapter = _CHAPTER.match(line)
            if chapter:
                chapters = True
                name = re.sub(r"[\s.·…]+\d+$", "", chapter.group(1))
                entries.append({"title": _tidy(name), "level": 0, "printed": None})
                continue
            m = _ENTRY.match(line)
            if not m:
                continue
            numbered = _NUMBERED.match(m.group("title"))
            level = 1 if chapters else (1 if numbered else 0)
            title = _NUMBERED.sub("", m.group("title"))
            entries.append({"title": _tidy(title), "level": level, "printed": int(m.group("page"))})
    if not entries:
        return []

    # printed numbers may restart each chapter, so find each heading in the body instead
    body = [[_key(line) for line in text.splitlines()] for text in pages]
    cursor = contents[-1] + 1
    base = None  # PDF page where the current chapter's numbering starts
    for e in entries:
        key = _key(e["title"])
        hit = next((i for i in range(cursor, len(pages)) if key in body[i]), None)
        if hit is None and len(key) > 12:
            hit = next((i for i in range(cursor, min(cursor + 15, len(pages))) if any(line.startswith(key[:24]) for line in body[i])), None)
        if e["level"] == 0 and e["printed"] is None:
            base = hit if hit is not None else cursor
        if hit is None:
            guess = (base if base is not None else contents[-1] + 1) + (e["printed"] or 1) - 1
            hit = min(max(guess, cursor), len(pages) - 1)
        e["page_from"] = hit + 1
        cursor = hit
    return entries


def _bookmarks(reader: PdfReader) -> list[dict[str, Any]]:
    entries: list[dict[str, Any]] = []

    def walk(items, level: int) -> None:
        for item in items:
            if isinstance(item, list):
                walk(item, level + 1)
            elif level < 2:
                page = reader.get_destination_page_number(item)
                if page is not None and page >= 0:
                    entries.append({"title": _tidy(str(item.title)), "level": level, "page_from": page + 1})

    walk(reader.outline, 0)
    return entries


def _add_ends(entries: list[dict[str, Any]], total: int) -> list[dict[str, Any]]:
    for i, e in enumerate(entries):
        later = [x["page_from"] for x in entries[i + 1:] if x["level"] <= e["level"]]
        end = later[0] if later else total
        if later and e["level"] == 0:
            end -= 1
        e["page_to"] = max(e["page_from"], end)
    return entries


@lru_cache(maxsize=16)
def _read(path: Path, mtime: int) -> tuple[str, list[dict[str, Any]]]:
    """Reading a long PDF takes seconds, so keep the result until the file changes."""
    reader = PdfReader(path)
    entries = topic_entries(_bookmarks(reader))
    method = "bookmarks"
    if len(entries) < 3:
        method = "contents pages"
        first = [page.extract_text() or "" for page in reader.pages[:40]]
        entries = topic_entries(parse_contents(first + [page.extract_text() or "" for page in reader.pages[40:]])) if _contents_pages(first) else []
    return method, _add_ends(entries, len(reader.pages)) if entries else []


def page_count(resource_id: int) -> int:
    with connect() as conn:
        row = conn.execute("SELECT path_or_url FROM resource WHERE id=?", (resource_id,)).fetchone()
    return len(PdfReader(row["path_or_url"]).pages)


# book furniture, figure captions and slide numbers are not things you study
_NOT_TOPIC = re.compile(r"(?i)^(fig(ure|\.)?\s*\d|table\s*\d|slide\s*\d|((half )?title|copyright)( page)?\b"
                        r"|(front |back )?cover$|dedication|preface|foreword|acknowledg|(table of |brief )?contents$"
                        r"|index$|glossary|bibliography|references$|answers?\b|about the authors?)")


def topic_entries(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Keep real headings. A file that is mostly slide numbers has none."""
    slides = sum(1 for e in entries if re.match(r"(?i)slide\s*\d", e["title"]))
    if slides * 2 > len(entries):
        return []
    kept = [{**e, "title": " ".join(e["title"].split())} for e in entries]
    return [e for e in kept if e["title"] and not _NOT_TOPIC.match(e["title"])]


def read_outline(resource_id: int) -> dict[str, Any]:
    with connect() as conn:
        row = conn.execute("SELECT id, title, path_or_url FROM resource WHERE id=? AND COALESCE(status,'active')!='removed'", (resource_id,)).fetchone()
    if not row:
        raise ValueError("File not found")
    path = Path(row["path_or_url"])
    if path.suffix.lower() != ".pdf" or not path.is_file():
        raise ValueError("Topics can only be read from a PDF that is still on disk")
    method, entries = _read(path, path.stat().st_mtime_ns)
    if not entries:
        raise ValueError("This PDF has no bookmarks and no contents page I can read, so I will not guess its topics.")
    return {"resource_id": row["id"], "title": row["title"], "method": method, "entries": [dict(e) for e in entries]}
