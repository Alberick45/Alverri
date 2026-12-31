"""The real title and picture of a saved link, fetched when you ask and kept on your computer."""
from __future__ import annotations

import hashlib
import ipaddress
import json
import socket
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from lxml import html

from ..library import copies
from . import helpers

_KINDS = ((b"\x89PNG", ".png"), (b"\xff\xd8\xff", ".jpg"), (b"GIF8", ".gif"), (b"RIFF", ".webp"))


def _public(url: str) -> str:
    """Only ordinary public web addresses: a saved link must not reach this computer or your network."""
    parts = urllib.parse.urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname or parts.port not in (None, 80, 443):
        raise ValueError("Only public web links can be fetched.")
    for info in socket.getaddrinfo(parts.hostname, parts.port or 443, proto=socket.IPPROTO_TCP):
        if not ipaddress.ip_address(info[4][0].split("%")[0]).is_global:
            raise ValueError("Only public web links can be fetched.")
    return url


class _Checked(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, _public(newurl))


def _get(url: str, limit: int) -> tuple[bytes, str]:
    cfg = helpers.settings()
    request = urllib.request.Request(_public(url), headers={"User-Agent": cfg["user_agent"]})
    with urllib.request.build_opener(_Checked).open(request, timeout=cfg["preview_timeout_seconds"]) as response:
        return response.read(limit), response.geturl()


def _folder() -> Path:
    return copies.files_root() / "research" / "previews"


def _key(url: str) -> str:
    return hashlib.sha1(url.encode("utf-8")).hexdigest()[:20]


def saved(url: str) -> dict[str, Any] | None:
    path = _folder() / f"{_key(url)}.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _meta(page: Any, *names: str) -> str:
    for name in names:
        values = page.xpath("//meta[@property=$n or @name=$n]/@content", n=name)
        if values and values[0].strip():
            return " ".join(values[0].split())
    return ""


def page_text(url: str) -> dict[str, str] | None:
    """What a page says it is about. Nothing is kept; None when it cannot be read."""
    cfg = helpers.settings()
    try:
        data, _ = _get(url, cfg["preview_page_kb"] * 1024)
        page = html.fromstring(data)
        headings = " ".join(" ".join(h.text_content().split()) for h in page.xpath("//h1|//h2"))
        title = _meta(page, "og:title", "twitter:title") or " ".join((page.findtext(".//title") or "").split())
        return {"title": title[:200], "about": _meta(page, "og:description", "description")[:300], "headings": headings[:600]}
    except Exception:  # offline, refused, private or not a web page
        return None


def fetch(url: str) -> dict[str, Any]:
    """Visit the link once. A page that cannot be read is remembered as having nothing."""
    cfg = helpers.settings()
    found = {"title": "", "about": "", "image": ""}
    try:
        data, final = _get(url, cfg["preview_page_kb"] * 1024)
        page = html.fromstring(data)

        found["title"] = (_meta(page, "og:title", "twitter:title") or " ".join((page.findtext(".//title") or "").split()))[:200]
        found["about"] = _meta(page, "og:description", "description")[:300]
        picture = _meta(page, "og:image", "twitter:image")
        if not picture:  # no preview picture: take the first large one on the page
            large = [i.get("src") for i in page.iter("img") if (i.get("width") or "").isdigit() and int(i.get("width")) >= 200]
            picture = next((s for s in large if s), "")
        if picture:
            limit = cfg["preview_image_mb"] * 1024 * 1024
            bytes_, _ = _get(urllib.parse.urljoin(final, picture), limit + 1)
            suffix = next((s for head, s in _KINDS if bytes_.startswith(head)), "")
            if suffix and len(bytes_) <= limit:
                _folder().mkdir(parents=True, exist_ok=True)
                (_folder() / f"{_key(url)}{suffix}").write_bytes(bytes_)
                found["image"] = f"research/previews/{_key(url)}{suffix}"
    except ValueError:
        raise
    except Exception:  # offline, refused or not a web page
        if not found["title"]:
            raise ValueError("That page could not be read just now.")
    _folder().mkdir(parents=True, exist_ok=True)
    (_folder() / f"{_key(url)}.json").write_text(json.dumps(found), encoding="utf-8")
    return found
