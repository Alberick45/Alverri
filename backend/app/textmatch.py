"""Word matching shared by each module's search. No tables are named here."""
from __future__ import annotations


def where(columns: str, words: list[str], every: bool) -> tuple[str, list[str]]:
    """An SQL condition: all the words (or any one of them) appear somewhere in the given text."""
    test = f"lower({columns}) LIKE ? ESCAPE '\\'"
    params = [f"%{w.replace(chr(92), chr(92) * 2).replace('%', chr(92) + '%').replace('_', chr(92) + '_')}%" for w in words]
    return "(" + (" AND " if every else " OR ").join([test] * len(words)) + ")", params


def snippet(text: str, words: list[str], size: int) -> str:
    """The part of a text around the first word found."""
    flat = " ".join((text or "").split())
    low = flat.lower()
    at = min((i for i in (low.find(w) for w in words) if i >= 0), default=0)
    start = max(0, at - size // 3)
    cut = flat[start:start + size]
    return ("… " if start else "") + cut + (" …" if start + size < len(flat) else "")
