"""A class timetable from a picture, PDF or Word file, turned into lines you can check and correct."""
from __future__ import annotations

import io
import json
import re
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from . import school

_OCR = Path(__file__).resolve().parents[3] / "scripts" / "windows" / "ocr.ps1"
_NAMES = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
_DAY = re.compile(r"^(mon|tue|wed|thu|fri|sat|sun)(day|sday|nesday|rsday|urday|s|r|rs)?\.?$", re.IGNORECASE)
_RANGE = re.compile(r"(\d{1,2}(?:[:.h]\d{2})?\s*(?:[ap]\.?m\.?)?)\s*(?:-|–|—|to)\s*(\d{1,2}(?:[:.h]\d{2})?\s*(?:[ap]\.?m\.?)?)", re.IGNORECASE)


def _day(text: str) -> int | None:
    match = _DAY.match(text.strip(" :|"))
    return ("mon", "tue", "wed", "thu", "fri", "sat", "sun").index(match.group(1).lower()) if match else None


def grid(rows: list[list[str]]) -> list[str]:
    """A table with days down the side and times along the top, or the other way round."""
    if not rows:
        return []
    top_days = sum(_day(c) is not None for c in rows[0])
    if top_days >= 2:  # turn it so that days run down the side
        width = max(map(len, rows))
        rows = [list(column) for column in zip(*[r + [""] * (width - len(r)) for r in rows])]
    header = next((r for r in rows if sum(bool(_RANGE.search(c)) for c in r) >= 2), None)
    if not header:
        return []
    out = []
    for row in rows:
        day = _day(row[0]) if row else None
        if day is None:
            continue
        runs: list[list[str]] = []
        for slot, cell in zip(header[1:], row[1:]):
            title, when = " ".join(cell.split()), _RANGE.search(slot)
            if not title or not when or title.lower() in ("break", "lunch", "free"):
                continue
            if runs and runs[-1][2] == title and runs[-1][1] == when.group(1):
                runs[-1][1] = when.group(2)  # one class across two periods
            else:
                runs.append([when.group(1), when.group(2), title])
        out += [f"{_NAMES[day]} {a}-{b} {title}" for a, b, title in runs]
    return out


def _phrases(words: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Words close together on one line are one cell."""
    lines: list[list[dict[str, Any]]] = []
    for w in sorted(words, key=lambda w: w["y"] + w["h"] / 2):
        middle = w["y"] + w["h"] / 2
        if lines and abs(middle - (lines[-1][0]["y"] + lines[-1][0]["h"] / 2)) < w["h"] * 0.6:
            lines[-1].append(w)
        else:
            lines.append([w])
    out = []
    for line in lines:
        cell: list[dict[str, Any]] = []
        for w in sorted(line, key=lambda w: w["x"]):
            if cell and w["x"] - (cell[-1]["x"] + cell[-1]["w"]) > w["h"] * 1.2:
                out.append(cell)
                cell = []
            cell.append(w)
        out.append(cell)
    return [{"text": " ".join(w["text"] for w in c), "x": (c[0]["x"] + c[-1]["x"] + c[-1]["w"]) / 2,
             "y": c[0]["y"] + c[0]["h"] / 2, "h": c[0]["h"]} for c in out]


def _combine(readings: list[list[dict[str, Any]]]) -> list[dict[str, Any]]:
    """The reader misses different words at different sizes, so keep everything seen, once. The fuller reading wins."""
    kept: list[dict[str, Any]] = []
    for w in sorted((w for r in readings for w in r), key=lambda w: -len(re.sub(r"\W", "", w["text"]))):
        x, y = w["x"] + w["w"] / 2, w["y"] + w["h"] / 2
        if not any(k["x"] - 2 <= x <= k["x"] + k["w"] + 2 and abs(y - (k["y"] + k["h"] / 2)) < k["h"] * 0.6 for k in kept):
            kept.append(w)
    return kept


def _tidy(lines: list[str]) -> list[str]:
    """One spelling for times; a class starting before 5 in the morning is a misread, so it is dropped."""
    return [line for line in _plain("\n".join(lines)) if line.split()[1] >= "05:00"]


def from_words(words: list[dict[str, Any]]) -> list[str]:
    """Rebuild the table from where each word sits; otherwise read it line by line."""
    # "1300-15:00" has lost its colon
    words = [{**w, "text": re.sub(r"\b(\d{1,2})(\d{2})(?=\s*[-–—]|$)", r"\1:\2", w["text"]) if re.search(r"\d[-–—.:]", w["text"]) else w["text"]} for w in words]
    cells = _phrases(words)
    days = [c for c in cells if _day(c["text"]) is not None]
    times = [c for c in cells if _RANGE.search(c["text"])]

    def aligned(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        groups = [[o for o in items if abs(o["y"] - c["y"]) < c["h"]] for c in items]
        return sorted(max(groups, key=len, default=[]), key=lambda c: c["x"])

    top_times, top_days = aligned(times), aligned(days)
    heads = top_times if len(top_times) >= 2 else top_days if len(top_days) >= 2 else []
    sides = sorted(days if heads is top_times else times, key=lambda c: c["y"])
    if heads and len(sides) >= 1:
        table = [[""] + [h["text"] for h in heads]] + [[s["text"]] + [""] * len(heads) for s in sides]
        for c in cells:
            if c in heads or c in sides or c["y"] <= heads[0]["y"]:
                continue
            row = min(range(len(sides)), key=lambda i: abs(sides[i]["y"] - c["y"]))
            column = min(range(len(heads)), key=lambda i: abs(heads[i]["x"] - c["x"]))
            table[row + 1][column + 1] = f"{table[row + 1][column + 1]} {c['text']}".strip()
        found = grid(table)
        if found:
            return found
    lines: dict[int, list[str]] = {}
    for c in cells:
        lines.setdefault(round(c["y"] / max(c["h"], 1)), []).append(c["text"])
    return _plain("\n".join(" ".join(parts) for _, parts in sorted(lines.items())))


def _plain(text: str) -> list[str]:
    def clock(t: str) -> str:
        return f"{int(t[:2]):02d}:{t[3:]}"
    return [f"{_NAMES[c['weekday']]} {clock(c['start'])}-{clock(c['finish'])} {c['title']}" for c in school.parse(text)]


def _word(data: bytes) -> list[str]:
    import docx

    document = docx.Document(io.BytesIO(data))
    for table in document.tables:
        found = grid([[cell.text for cell in row.cells] for row in table.rows])
        if found:
            return found
    rows = [" ".join(cell.text for cell in row.cells) for table in document.tables for row in table.rows]
    return _plain("\n".join(rows + [p.text for p in document.paragraphs]))


def _pdf(data: bytes) -> list[str]:
    from pypdf import PdfReader

    out: list[str] = []
    for page in PdfReader(io.BytesIO(data)).pages[:10]:
        words: list[dict[str, Any]] = []

        def take(text, cm, tm, font, size) -> None:
            x, y = tm[4] * cm[0] + tm[5] * cm[2] + cm[4], tm[4] * cm[1] + tm[5] * cm[3] + cm[5]
            high = (size or 10) * abs(cm[3] or 1)
            if text.strip():  # PDF counts up from the bottom of the page
                words.append({"text": text.strip(), "x": x, "y": -y, "w": len(text.strip()) * high * 0.5, "h": high})

        page.extract_text(visitor_text=take)
        out += from_words(words) if words else []
    return out


def _picture(data: bytes, suffix: str) -> list[str]:
    with tempfile.TemporaryDirectory() as folder:
        image = Path(folder) / f"timetable{suffix}"
        image.write_bytes(data)
        readings = []
        for enlarge in (1, 2, 3):
            run = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(_OCR), "-Path", str(image), "-Enlarge", str(enlarge)],
                                 capture_output=True, text=True, timeout=60)
            if run.returncode:
                raise ValueError("Windows could not read that picture. Try a sharper screenshot, or type the classes in.")
            words = json.loads(run.stdout or "[]")
            readings.append(words if isinstance(words, list) else [words])
    return from_words(_combine(readings))


def read(name: str, data: bytes) -> list[str]:
    suffix = Path(name).suffix.lower()
    try:
        if suffix == ".docx":
            found = _word(data)
        elif suffix == ".pdf":
            found = _pdf(data)
        elif suffix in (".png", ".jpg", ".jpeg", ".bmp"):
            found = _picture(data, suffix)
        else:
            raise ValueError("Use a picture (png, jpg), a PDF or a Word (.docx) file")
    except ValueError:
        raise
    except Exception as exc:  # a damaged or unusual file
        raise ValueError("That file could not be read") from exc
    found = _tidy(found)
    if not found:
        raise ValueError("No classes found in it. A scanned PDF works better as a screenshot.")
    return found
