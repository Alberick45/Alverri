"""Guess which course a file belongs to from the folders it sits in."""
from __future__ import annotations

import re
from pathlib import Path

_SEMESTER = re.compile(r"(?i)\bsem(ester)?\b")
_NOT_A_SUBJECT = re.compile(r"(?i)^(lev(el)?\s*\d+|l\d+|year\s*\d+|misc\w*|slides?|notes?|lectures?|studies)$")
# practice and exam material belongs to a course but is not a topic of its own
_PRACTICE = re.compile(r"(?i)tutorial|quiz|exam|question|answer|solution|devoir|assignment|mcq|q\s*&\s*a")
_NUMBERED_PART = re.compile(r"(?i)^\W*\d*\W*(chapter|lecture|unit|week|topic|part)\W*\d+\W*$")


def clean_name(text: str) -> str:
    name = re.sub(r"(?i)\b(pdf|updated|handout|notes|sem(ester)?\s*\d|\d{2}-\d{2}|(19|20)\d{2})\b", " ", text.replace("_", " "))
    name = re.sub(r"\s+", " ", name).strip(" .-–()")
    return (name.title() if name.isupper() or name.islower() else name) or text.strip()


def guess_course(path: str, roots: list[str]) -> str:
    """The folder just under a semester folder, else the nearest folder that names a subject, else the file."""
    full = Path(path)
    parts = list(full.parts[:-1])
    for root in sorted((Path(r) for r in roots), key=lambda r: len(r.parts)):
        if full.is_relative_to(root):
            parts = list(full.relative_to(root).parts[:-1])
            break
    semesters = [i for i, part in enumerate(parts) if _SEMESTER.search(part)]
    if semesters:
        below = [p for p in parts[semesters[-1] + 1:] if not _NOT_A_SUBJECT.match(p)]
        return clean_name(below[0] if below else full.stem)
    named = [p for p in parts if not _NOT_A_SUBJECT.match(p)]
    return clean_name(named[-1] if named else full.stem)


def is_practice(filename: str) -> bool:
    return bool(_PRACTICE.search(Path(filename).stem))


def file_topic(filename: str, course: str) -> str:
    """A topic name for a file with no contents page. 'Chapter 3' alone would not say of what."""
    stem = Path(filename).stem
    name = clean_name(stem)
    return f"{course}: {name}" if _NUMBERED_PART.match(stem) else name
