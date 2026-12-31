"""Read chosen pages so they can be matched on what they say, and group the unfiled ones into possible new topics."""
from __future__ import annotations

import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from ..research import service as research
from . import service, sorter


def read(items: list[dict[str, Any]], into: str) -> dict[str, Any]:
    cfg = service._config()
    safe = [i for i in items if sorter.allowed(i["url"], cfg["skip"], bookmarked="bookmark" in i["kinds"])]
    with ThreadPoolExecutor(cfg["read_workers"]) as pool:
        pages = list(pool.map(lambda i: research.read_page(i["url"]), safe))
    found = []
    for item, page in zip(safe, pages):
        if not page:
            continue
        title = page["title"] if item["title"] == item["url"] and page["title"] else item["title"]
        found.append({**item, "title": title, "about": f"{page['title']} {page['about']}".strip(), "headings": page["headings"]})
    topics = [t for t in service._topics() if into == "all" or t["kind"] == "research"]
    skip = cfg["skip"]
    links = sorter.match(found, topics, set(skip["ignore"].split()), set(skip["weak"].split()), cfg["min_cover"])
    for link, item in zip(links, found):
        link["about"] = item["about"][:300]
    return {"links": links, "unread": len(items) - len(links)}


def suggest(items: list[dict[str, str]]) -> list[dict[str, Any]]:
    """Words and word pairs that many unfiled links share, largest groups first. No AI."""
    cfg = service._config()
    skip = cfg["skip"]
    ignore = set(skip["ignore"].split()) | set(skip["weak"].split()) | set(cfg["group_ignore"].split())
    have = set()
    for topic in service._topics():
        have.add(" ".join(sorted(sorter.words(topic["title"], ignore))))

    terms: dict[str, set[str]] = defaultdict(set)
    for item in items:
        # drop the site's name at the end of a title: "... - YouTube", "... | Study.com"
        title = re.sub(r"\s[-|–—:]\s[^-|–—:]{1,30}$", "", item["title"])
        text = re.sub(r"\S+://\S+|\b\S+\.(?:com|org|net|html?)\b\S*", " ", f"{title}. {item.get('about', '')}").lower()
        for phrase in re.split(r"[^a-z0-9+# ]+", text):
            kept = [next(iter(sorter.words(w, ignore)), "") for w in phrase.split()]
            for i, word in enumerate(kept):
                if not word:
                    continue
                terms[word].add(item["url"])
                if i + 1 < len(kept) and kept[i + 1] and kept[i + 1] != word:
                    terms[f"{word} {kept[i + 1]}"].add(item["url"])

    too_common = max(cfg["min_group"] * 4, len(items) // 8)
    used: set[str] = set()
    groups: list[dict[str, Any]] = []
    while len(groups) < cfg["max_groups"]:
        def score(entry: tuple[str, set[str]]) -> tuple[float, str]:
            term, urls = entry
            fresh = len(urls - used)
            if fresh < cfg["min_group"] or len(urls) > too_common or " ".join(sorted(term.split())) in have:
                return (0, term)
            return (fresh * (2.5 if " " in term else 1), term)

        best = max(terms.items(), key=score, default=None)
        if not best or not score(best)[0]:
            break
        urls = best[1] - used
        used |= urls
        groups.append({"name": best[0], "urls": sorted(urls)})
    return groups
