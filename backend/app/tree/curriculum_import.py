"""Course lists brought in as a CSV (one course a row). Shared by every profile on this computer."""
from __future__ import annotations

import csv
import io
import json
import re
from typing import Any

from ..db import main_db_path

_WANTED = {"school": "school", "programme": "programme", "program": "programme", "year": "year", "semester": "semester", "coursecode": "code",
           "coursetitle": "title", "credits": "credits", "coreelective": "kind", "sourceurl": "source", "status": "status"}


def _file():
    return main_db_path().parent / "curriculum.json"


def saved() -> list[dict[str, Any]]:
    try:
        return json.loads(_file().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []


def read(data: bytes) -> list[dict[str, Any]]:
    """Rows become one outline per school, programme, level and semester. Anything incomplete is left out."""
    rows = csv.DictReader(io.StringIO(data.decode("utf-8-sig", errors="replace")))
    names = {f: _WANTED.get(re.sub(r"[^a-z]", "", f.lower())) for f in rows.fieldnames or []}
    if not {"school", "programme", "year", "semester", "title"} <= set(names.values()):
        raise ValueError("The first line needs these columns: School, Programme, Year, Semester, Course title")
    out: dict[tuple, dict[str, Any]] = {}
    for raw in rows:
        row = {names[k]: (v or "").strip() for k, v in raw.items() if names.get(k)}
        year, semester = re.search(r"\d+", row.get("year", "")), re.search(r"[12]|first|second", row.get("semester", ""), re.IGNORECASE)
        if not (row.get("school") and row.get("programme") and row.get("title") and year and semester) or row["title"].lower() == "not found":
            continue
        level = int(year.group()) if int(year.group()) >= 100 else int(year.group()) * 100
        half = 2 if semester.group().lower() in ("2", "second") else 1
        key = (row["school"][:120], row["programme"][:120], f"Level {level}", half)
        status = row.get("status", "").lower() or "unchecked"
        part = out.setdefault(key, {"university": key[0], "programme": key[1], "level": key[2], "semester": half, "courses": [],
                                    "note": f"From a list you added, marked {status[:30]}.", "source": row.get("source", "")[:300]})
        code, credits = row.get("code", ""), re.search(r"\d+", row.get("credits", ""))
        title = f"{code}: {row['title']}" if code and code.lower() != "not found" else row["title"]
        part["courses"].append([title[:200], int(credits.group()) if credits else 0, "elective" not in row.get("kind", "").lower()])
    if not out:
        raise ValueError("No complete rows were found in that file")
    return list(out.values())


def add(data: bytes) -> dict[str, int]:
    new = read(data)
    key = lambda o: (o["university"], o["programme"], o["level"], o["semester"])
    merged = {key(o): o for o in saved()}
    merged.update({key(o): o for o in new})
    _file().write_text(json.dumps(list(merged.values()), ensure_ascii=False), encoding="utf-8")
    return {"semesters": len(new), "courses": sum(len(o["courses"]) for o in new), "programmes": len({(o["university"], o["programme"]) for o in new})}
