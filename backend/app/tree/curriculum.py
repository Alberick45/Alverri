"""What each class studies, when school is in, and when you have probably moved up a class."""
from __future__ import annotations

import tomllib
from datetime import date
from pathlib import Path
from typing import Any

from . import curriculum_import

_CONFIG = Path(__file__).resolve().parents[3] / "config" / "curriculum.toml"
_UNIVERSITIES = _CONFIG.with_name("universities.toml")


def universities() -> dict[str, Any]:
    """The built-in lists, plus any you have added; yours win for the same semester."""
    data = tomllib.loads(_UNIVERSITIES.read_text(encoding="utf-8"))
    mine = curriculum_import.saved()
    by_name = {u["name"]: u for u in data["university"]}
    for part in mine:
        school = by_name.get(part["university"])
        if not school:
            school = by_name[part["university"]] = {"name": part["university"], "programmes": []}
            data["university"].append(school)
        if part["programme"] not in school["programmes"]:
            school["programmes"].append(part["programme"])
    data["outline"] = mine + data["outline"]
    return data


def config() -> dict[str, Any]:
    return tomllib.loads(_CONFIG.read_text(encoding="utf-8"))


def grades() -> dict[str, list[str]]:
    cfg = config()
    out: dict[str, list[str]] = {}
    for stage in cfg["stage"]:
        out.setdefault(stage["level"], []).extend(stage["classes"])
    return {**out, **cfg["levels_without"]}


def programmes(level: str, university: str = "") -> list[str]:
    if level == "University":
        return next((u["programmes"] for u in universities()["university"] if u["name"] == university), [])
    return [p["name"] for p in config()["programme"] if p["level"] == level]


def outline(university: str, programme: str, grade: str, semester: int) -> dict[str, Any]:
    """The courses of one semester, where there is a list for it."""
    for part in universities()["outline"]:
        if (part["university"], part["programme"], part["level"], part["semester"]) == (university, programme, grade, semester):
            return {"courses": [{"title": t, "credits": n, "core": core} for t, n, core in part["courses"]], "note": part.get("note", "")}
    return {"courses": [], "note": ""}


def subjects(grade: str, programme: str = "") -> list[dict[str, Any]]:
    cfg = config()
    for stage in cfg["stage"]:
        if grade in stage["classes"]:
            chosen = next((p["electives"] for p in cfg["programme"] if p["level"] == stage["level"] and p["name"] == programme), [])
            return [{"title": t, "core": True} for t in stage["subjects"]] + [{"title": t, "core": False} for t in [*stage["optional"], *chosen]]
    return []


def semester(day: date) -> str:
    """Which university semester it probably is, written "2026-1"."""
    start = universities()["year_starts_month"]
    year = day.year if day.month >= start else day.year - 1
    return f"{year}-{1 if day.month >= start else 2}"


def starter_topics(subject: str, level: str = "") -> list[str]:
    cfg = config()
    junior = cfg.get("starter_topics_junior", {}) if level == "Junior high" else {}
    return junior.get(subject) or cfg["starter_topics"].get(subject, [subject])


def school_year(day: date) -> int:
    return day.year if day.month >= config()["year_starts_month"] else day.year - 1


def next_grade(grade: str) -> str:
    order = [g for level in grades().values() for g in level]
    at = order.index(grade) if grade in order else len(order)
    if at + 1 >= len(order) or grade in ("Level 400", "Postgraduate"):
        return ""
    return order[at + 1]


def holiday(level: str, day: date) -> str:
    """The day school reopens if today falls in a known holiday, otherwise empty."""
    terms = config()["terms"]
    if level not in terms["levels"]:
        return ""
    spans = [(date.fromisoformat(a), date.fromisoformat(b)) for a, b in terms["dates"]]
    if day < spans[0][0] or any(a <= day <= b for a, b in spans):
        return ""
    return next((a.isoformat() for a, _ in spans if a > day), "")
