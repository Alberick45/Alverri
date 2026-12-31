"""Drop what is private or noise, then suggest a topic for each link by its words. No AI, no internet."""
from __future__ import annotations

import ipaddress
import math
import re
from typing import Any
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit


def words(text: str, ignore: set[str]) -> set[str]:
    found = set()
    for word in re.findall(r"[a-z0-9]+(?:\+\+|#)?", text.lower()):
        if len(word) > 4 and word.endswith("s") and not word.endswith("ss"):
            word = word[:-1]
        if len(word) >= 3 and word not in ignore and not word.isdigit():
            found.add(word)
    return found


def tidy_url(url: str) -> str:
    parts = urlsplit(url)
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if not k.startswith("utm_") and k not in ("fbclid", "gclid", "si", "pp", "t")])
    return urlunsplit((parts.scheme, parts.netloc.lower(), parts.path, query, ""))


def allowed(url: str, skip: dict[str, Any], bookmarked: bool = False) -> bool:
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
    except ValueError:
        return False
    if parts.scheme not in ("http", "https") or not host or "." not in host or parts.username:
        return False
    try:
        ipaddress.ip_address(host)
        return False  # routers, cameras and local tools
    except ValueError:
        pass
    hosts = skip["hosts"] + ([] if bookmarked else skip["history_only_hosts"])
    if any(host == h or host.endswith("." + h) for h in hosts):
        return False
    rest = url.lower().split(parts.netloc.lower(), 1)[-1]
    for word in skip["words"]:
        # anywhere in the site's name; elsewhere as a whole word, so "accounting" or "author" are kept
        if word in host:
            return False
        before = "(?<![a-z])" if word[0].isalpha() else ""
        after = "(?![a-z])" if word[-1].isalpha() else ""
        if re.search(before + re.escape(word) + after, rest):
            return False
    return True


def clean(items: list[dict[str, str]], skip: dict[str, Any], seen: set[str]) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """Items worth showing (one per address, remembering every place it was found), and why others were left out."""
    saved = {tidy_url(u).rstrip("/") for u in seen if u}
    kept: dict[str, dict[str, Any]] = {}
    left = {"private": 0, "repeated": 0, "saved": 0}
    for item in items:
        if not allowed(item["url"], skip, item["from"] == "bookmark"):
            left["private"] += 1
            continue
        url = tidy_url(item["url"])
        key = url.rstrip("/")
        if key in saved:
            left["saved"] += 1
        elif key in kept:
            left["repeated"] += 1
            if item["from"] not in kept[key]["kinds"]:
                kept[key]["kinds"].append(item["from"])
        else:
            kept[key] = {**item, "url": url, "title": " ".join(item["title"].split())[:300] or url, "kinds": [item["from"]]}
    return list(kept.values()), left


def match(items: list[dict[str, Any]], topics: list[dict[str, Any]], ignore: set[str], weak: set[str], min_cover: float) -> list[dict[str, Any]]:
    """Suggest a topic for each link, and say how much to trust it.

    sure: two words of the topic (one of them in the page title), or the name of a one-word research topic in the title.
    possible: a single word in the title that is a good part of the topic's name. Never filed without a tick.
    """
    named = [(t, words(t["title"], ignore), words(t.get("course_title") or "", ignore)) for t in topics]
    seen_in: dict[str, int] = {}
    having: dict[str, list[int]] = {}
    for i, (_, own, _course) in enumerate(named):
        for w in own:
            seen_in[w] = seen_in.get(w, 0) + 1
            having.setdefault(w, []).append(i)
    weight = {w: math.log(1 + len(named) / n) for w, n in seen_in.items()}

    out = []
    for item in items:
        parts = urlsplit(item["url"])
        # addresses inside a title, and endings like .html, are not words about the page
        title = words(re.sub(r"\S+://\S+|\b\S+\.(?:com|org|net|html?)\b\S*", " ", item["title"]), ignore)
        path = re.sub(r"\.[a-z0-9]{2,5}(?=/|$)", "", unquote(parts.path).lower())
        title |= words(item.get("about", ""), ignore)  # what a page says about itself, once it has been read
        text = title | words(f"{item.get('folder', '')} {(parts.hostname or '').rsplit('.', 1)[0]} {path} {item.get('headings', '')}", ignore)
        best, best_rank, why, level = None, (0, 0.0), [], "none"
        for i in sorted({i for w in text for i in having.get(w, ())}):  # only topics sharing a word
            topic, own, course = named[i]
            hit = own & text
            total = sum(weight[w] for w in own)
            got = sum(weight[w] for w in hit)
            alone = len(own) == 1 and topic.get("kind") == "research" and not hit & weak
            if hit & title and (len(hit) >= 2 or alone):
                rank = (2, got * (1 + got / total) + 0.5 * len(course & text))
            elif hit & title and got / total >= min_cover:
                rank = (1, got * (1 + got / total) + 0.5 * len(course & text))
            else:
                continue
            if rank > best_rank:
                best, best_rank, why, level = topic["id"], rank, sorted(hit), "sure" if rank[0] == 2 else "possible"
        out.append({"url": item["url"], "title": item["title"], "kinds": item["kinds"], "topic_id": best, "level": level, "why": ", ".join(why)})
    return out
