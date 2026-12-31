"""MathML to TeX. Wiki pages send equations as MathML only, which the screens cannot show as Markdown."""
from __future__ import annotations

import re

_ESCAPE = {"{": r"\{", "}": r"\}", "%": r"\%", "#": r"\#", "&": r"\&", "$": r"\$", "_": r"\_", "|": r"\vert ", "\\": r"\backslash ", "−": "-"}
_INVISIBLE = "\u2061\u2062\u2063\u2064\u200b"
_FUNCTIONS = {"sin", "cos", "tan", "log", "ln", "exp", "max", "min", "lim", "det", "sup", "inf", "gcd", "arg", "cot", "sec", "csc", "sinh", "cosh", "tanh"}
_ACCENTS = {"→": r"\vec", "⃗": r"\vec", "¯": r"\overline", "‾": r"\overline", "―": r"\overline", "^": r"\hat", "ˆ": r"\hat", "~": r"\tilde", "˜": r"\tilde", "˙": r"\dot", "¨": r"\ddot"}
_FONTS = {"bold": r"\mathbf", "bold-italic": r"\boldsymbol", "double-struck": r"\mathbb", "script": r"\mathcal", "fraktur": r"\mathfrak", "normal": r"\mathrm"}
_OPEN = {"(": "(", "[": "[", "{": r"\{", "|": r"\vert", "‖": r"\Vert", "⟨": r"\langle"}
_CLOSE = {")": ")", "]": "]", "}": r"\}", "|": r"\vert", "‖": r"\Vert", "⟩": r"\rangle"}


def _text(node) -> str:
    return "".join(node.itertext()).strip()


def _escape(text: str) -> str:
    return "".join(_ESCAPE.get(c, c) for c in text if c not in _INVISIBLE)


def _kids(node) -> list:
    return [c for c in node if isinstance(c.tag, str)]


def _group(parts: list[str]) -> str:
    out = ""
    for part in parts:
        # a command followed by a letter needs a space: \alpha x, not \alphax
        if out and part[:1].isalpha() and re.search(r"\\[a-zA-Z]+$", out):
            out += " "
        out += part
    return out


def _row(nodes: list) -> str:
    """A run of siblings. Brackets around a table must stretch with it."""
    if len(nodes) >= 2 and nodes[0].tag == "mo" and any(n.tag == "mtable" or n.find(".//mtable") is not None for n in nodes[1:]):
        first, last = _text(nodes[0]), _text(nodes[-1]) if nodes[-1].tag == "mo" else ""
        if first in _OPEN:
            closed = last in _CLOSE and len(nodes) > 2
            inner = _group([tex(n) for n in nodes[1:-1 if closed else len(nodes)]])
            return rf"\left{_OPEN[first]} {inner}\right{_CLOSE[last] if closed else '.'}"
    return _group([tex(n) for n in nodes])


def tex(node) -> str:
    tag = node.tag if isinstance(node.tag, str) else ""
    kids = _kids(node)
    part = [tex(k) for k in kids] if tag in ("msub", "msup", "msubsup", "mfrac", "mroot", "munder", "mover", "munderover") else []
    if tag in ("annotation", "annotation-xml"):
        return ""
    if tag in ("mi", "mn", "mo", "mtext", "ms"):
        text = _text(node)
        if tag == "mtext":
            return rf"\text{{{''.join(c for c in node.text_content() if c not in '{}$\\')}}}" if text else r"\ "
        font = _FONTS.get(node.get("mathvariant", ""))
        if tag == "mi" and text in _FUNCTIONS:
            return "\\" + text
        out = _escape(text)
        if tag == "mi" and len(text) > 1:
            return rf"{font or chr(92) + 'mathrm'}{{{out}}}"
        return rf"{font}{{{out}}}" if font and out and not (font == r"\mathrm" and tag != "mi") else out
    if tag == "mspace":
        return r"\ "
    if tag == "semantics":
        return tex(kids[0]) if kids else ""
    if tag == "msub" and len(part) == 2:
        return f"{{{part[0]}}}_{{{part[1]}}}"
    if tag == "msup" and len(part) == 2:
        return f"{{{part[0]}}}^{{{part[1]}}}"
    if tag == "msubsup" and len(part) == 3:
        return f"{{{part[0]}}}_{{{part[1]}}}^{{{part[2]}}}"
    if tag == "mfrac" and len(part) == 2:
        if node.get("linethickness") in ("0", "0px", "0em"):
            return rf"{{{part[0]} \atop {part[1]}}}"
        return rf"\frac{{{part[0]}}}{{{part[1]}}}"
    if tag == "msqrt":
        return rf"\sqrt{{{_row(kids)}}}"
    if tag == "mroot" and len(part) == 2:
        return rf"\sqrt[{part[1]}]{{{part[0]}}}"
    if tag in ("mover", "munder") and len(part) == 2:
        mark = _text(kids[1])
        if tag == "mover" and mark in _ACCENTS:
            return f"{_ACCENTS[mark]}{{{part[0]}}}"
        if tag == "munder" and mark in ("_", "̲", "¯", "‾", "―"):
            return rf"\underline{{{part[0]}}}"
        if mark in ("⏞", "⏟"):
            return rf"\{'over' if mark == '⏞' else 'under'}brace{{{part[0]}}}"
        if _text(kids[0]) in ("∑", "∏", "⋃", "⋂") or part[0] in (r"\max", r"\min", r"\lim"):
            return f"{part[0]}{'^' if tag == 'mover' else '_'}{{{part[1]}}}"
        return rf"\{'overset' if tag == 'mover' else 'underset'}{{{part[1]}}}{{{part[0]}}}"
    if tag == "munderover" and len(part) == 3:
        return f"{part[0]}_{{{part[1]}}}^{{{part[2]}}}"
    if tag == "mtable":
        rows = [" & ".join(_row(_kids(cell)) for cell in _kids(row)) for row in kids]
        return rf"\begin{{matrix}} {r' \\ '.join(rows)} \end{{matrix}}"
    if tag == "mfenced":
        return rf"\left{_OPEN.get(node.get('open', '('), '.')}{', '.join(tex(k) for k in kids)}\right{_CLOSE.get(node.get('close', ')'), '.')}"
    return _row(kids)  # math, mrow, mstyle, mpadded and anything else that only groups
