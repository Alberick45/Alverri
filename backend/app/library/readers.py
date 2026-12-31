"""Text from PowerPoint and web-page files, using only the standard library."""
from __future__ import annotations

import re
import zipfile
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree

_TEXT = "{http://schemas.openxmlformats.org/drawingml/2006/main}t"


def pptx_sections(path: Path) -> list[tuple[str, str]]:
    with zipfile.ZipFile(path) as deck:
        slides = {int(m.group(1)): name for name in deck.namelist() if (m := re.fullmatch(r"ppt/slides/slide(\d+)\.xml", name))}
        out = []
        for number in sorted(slides):
            root = ElementTree.fromstring(deck.read(slides[number]))
            text = "\n".join(t.text for t in root.iter(_TEXT) if t.text)
            if text.strip():
                out.append((f"Slide {number}", text))
    return out


class _Visible(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self.skipping = 0

    def handle_starttag(self, tag: str, attrs) -> None:
        self.skipping += tag in ("script", "style")

    def handle_endtag(self, tag: str) -> None:
        if tag in ("script", "style") and self.skipping:
            self.skipping -= 1

    def handle_data(self, data: str) -> None:
        if not self.skipping and data.strip():
            self.parts.append(data.strip())


def html_sections(path: Path) -> list[tuple[str, str]]:
    page = _Visible()
    page.feed(path.read_text(encoding="utf-8", errors="ignore"))
    text = "\n".join(page.parts)
    return [("Page", text)] if text else []
