"""Turn a page's HTML into Markdown, keeping headings, lists, tables and maths. Page text is only ever data."""
from __future__ import annotations

import re

from lxml import html as lxml_html

from . import mathml

_SKIP_TAGS = {"script", "style", "figure", "img", "noscript", "iframe", "form", "button", "input"}
_SKIP_CLASSES = {"toc", "infobox", "navbox", "reflist", "references", "mw-editsection", "reference", "metadata",
                 "noprint", "sidebar", "hatnote", "mbox-small", "ambox", "mw-empty-elt", "thumb", "catlinks"}
_END_HEADINGS = {"references", "see also", "external links", "further reading", "notes", "bibliography", "citations"}


def _tex(node) -> str | None:
    found = node.xpath('.//annotation[@encoding="application/x-tex"]/text()') or node.xpath(".//img/@alt")
    if not found:
        math = node if node.tag == "math" else node.find(".//math")
        return (_trim(mathml.tex(math)) or None) if math is not None else None
    tex = found[0].strip()
    wrapped = re.fullmatch(r"\{\\(?:display|text)style\s*(.*)\}", tex, re.S)
    return _trim(wrapped.group(1) if wrapped else tex)


def _trim(tex: str) -> str:
    """Drop spacing commands left at the end; a lone backslash there breaks the equation."""
    return re.sub(r"(?:(?<!\\)\\[ ,;]?|\s)+$", "", tex.strip())


def _inline(node) -> str:
    """The text of a node and what is inside it, on one line."""
    out = [node.text or ""]
    for child in node:
        out.append(_piece(child))
        out.append(child.tail or "")
    return re.sub(r"\s+", " ", "".join(out))


def _piece(node) -> str:
    if not isinstance(node.tag, str):
        return ""
    classes = set((node.get("class") or "").split())
    if node.tag == "math" or "mwe-math-element" in classes:
        tex = _tex(node)
        return f"${tex}$" if tex else ""
    if node.tag in _SKIP_TAGS or classes & _SKIP_CLASSES:
        return ""
    if node.tag == "code":
        code = node.text_content().strip()
        return f"`{code}`" if code and "`" not in code else code
    inner = _inline(node)
    if node.tag in ("b", "strong") and inner.strip():
        return f"**{inner.strip()}**"
    return inner


def _table(node) -> str:
    rows = [[_inline(c).strip().replace("|", "\\|") for c in row.xpath("./th|./td")] for row in node.iter("tr")]
    rows = [r for r in rows if r]
    if not rows:
        return ""
    width = max(map(len, rows))
    rows = [r + [""] * (width - len(r)) for r in rows]
    lines = ["| " + " | ".join(rows[0]) + " |", "|" + " --- |" * width]
    return "\n".join(lines + ["| " + " | ".join(r) + " |" for r in rows[1:]])


def _blocks(node, out: list[str]) -> None:
    for child in node:
        if not isinstance(child.tag, str) or child.tag in _SKIP_TAGS or set((child.get("class") or "").split()) & _SKIP_CLASSES:
            continue
        tag = child.tag
        if tag == "math" or "mwe-math-element" in (child.get("class") or "").split():
            out.append(_piece(child))
            continue
        if re.fullmatch(r"h[1-6]", tag):
            out.append("#" * max(2, min(4, int(tag[1]))) + " " + _inline(child).strip())
        elif tag == "p":
            out.append(_inline(child).strip())
        elif tag in ("ul", "ol"):
            items = [_inline(li).strip() for li in child.findall("li")]
            out.append("\n".join(f"{f'{n}.' if tag == 'ol' else '-'} {text}" for n, text in enumerate(filter(None, items), 1)))
        elif tag == "table":
            out.append(_table(child))
        elif tag == "pre":
            marked = " ".join(n.get("class") or "" for n in (child, node, *child.findall("code")))
            lang = re.search(r"(?:language|lang|mw-highlight-lang)-([\w+#-]+)", marked)
            out.append(f"```{lang.group(1) if lang else ''}\n" + child.text_content().strip("\n") + "\n```")
        elif tag == "dl":
            out.extend(_inline(part).strip() for part in child)
        else:
            _blocks(child, out)


def _displayed(block: str) -> str:
    """An equation on a line of its own is shown large and centred."""
    alone = re.fullmatch(r"\$([^$]+)\$\s*([.,;]?)", block.strip())
    return f"$$\n{alone.group(1)}{alone.group(2)}\n$$" if alone else block


def to_markdown(source: str, limit: int) -> str:
    if not source.strip():
        return ""
    out: list[str] = []
    _blocks(lxml_html.fragment_fromstring(source, create_parent="div"), out)
    kept, size = [], 0
    for block in map(_displayed, filter(str.strip, out)):
        if block.startswith("#") and block.lstrip("# ").strip().lower() in _END_HEADINGS:
            break
        if size + len(block) > limit and kept:
            break
        kept.append(block)
        size += len(block)
    while kept and kept[-1].startswith("#"):
        kept.pop()
    return "\n\n".join(kept)
