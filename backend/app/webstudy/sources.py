"""Ask the listed sites about a topic. Uses their public APIs, which allow reuse with credit."""
from __future__ import annotations

import gzip
import html
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from .markdown import to_markdown


class Offline(Exception):
    """No site could be reached, so the topic should be tried again later."""


class Busy(Exception):
    """A site asked us to slow down. Carries what the other sites gave, and how long to wait."""

    def __init__(self, found: list[dict[str, str]], wait: int) -> None:
        super().__init__("A site asked Alverri to slow down.")
        self.found, self.wait = found, wait


_last: dict[str, float] = {}


def get_json(url: str, cfg: dict[str, Any]) -> dict[str, Any]:
    host = urllib.parse.urlsplit(url).netloc
    time.sleep(max(0.0, _last.get(host, 0) + cfg["request_gap_seconds"] - time.monotonic()))
    _last[host] = time.monotonic()
    request = urllib.request.Request(url, headers={"User-Agent": cfg["user_agent"], "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(request, timeout=cfg["timeout_seconds"]) as response:
        data = response.read()
        if response.headers.get("Content-Encoding") == "gzip":
            data = gzip.decompress(data)
    return json.loads(data)


def words(text: str, cfg: dict[str, Any]) -> list[str]:
    found = [w.rstrip("s") for w in re.findall(r"[a-z0-9]+", text.lower()) if len(w) > 2 and w not in cfg["ignore_words"]]
    return list(dict.fromkeys(found))


def about(topic: str, text: str, cfg: dict[str, Any]) -> bool:
    wanted = words(topic, cfg)
    near_start = text.lower()[:1500]
    return bool(wanted) and sum(w in near_start for w in wanted) / len(wanted) >= cfg["min_match"]


def fits(topic: str, context: str, question: dict[str, Any], cfg: dict[str, Any]) -> bool:
    """A question must name the topic in its title. A one-word topic such as Duality means many
    things, so it must also mention the course or the topic above it."""
    title = html.unescape(question["title"])
    if question.get("score", 0) < 1 or not about(topic, title, cfg):
        return False
    wider = [w for w in words(context, cfg) if w not in words(topic, cfg)]
    everything = f"{title} {' '.join(question.get('tags', []))} {question.get('body', '')}".lower()
    return len(words(topic, cfg)) > 1 or not wider or any(w in everything for w in wider)


def practice(markdown: str) -> list[tuple[str, str, str]]:
    """A page's exercise and example sections, each with the solutions section that follows it, if any."""
    sections = [s.split("\n", 1) for s in re.split(r"\n(?=#{2,4} )", markdown) if s.startswith("#") and "\n" in s]
    named = [(head.lstrip("# ").strip(), text.strip()) for head, text in sections]
    out = []
    for i, (head, text) in enumerate(named):
        if re.search(r"exercise|problem|question|example|practice|quiz", head, re.I) and not re.search(r"solution|answer", head, re.I) and len(text) > 30:
            follow = named[i + 1] if i + 1 < len(named) else ("", "")
            out.append((head, text, follow[1] if re.search(r"solution|answer", follow[0], re.I) else ""))
    return out


def _wiki(host: str, topic: str, query: str, cfg: dict[str, Any]) -> list[dict[str, str]]:
    api = f"https://{host}/w/api.php?format=json&formatversion=2&"
    hits = get_json(api + urllib.parse.urlencode({"action": "query", "list": "search", "srsearch": query, "srlimit": 4}), cfg)
    found: list[dict[str, str]] = []
    for hit in hits.get("query", {}).get("search", []):
        if not any(w in hit["title"].lower() for w in words(topic, cfg)):
            continue  # a page that only mentions the topic in passing is not a lesson on it
        page = get_json(api + urllib.parse.urlencode({"action": "parse", "page": hit["title"], "prop": "text", "redirects": 1}), cfg)
        source = page.get("parse", {}).get("text", "")
        body = to_markdown(source, cfg["max_chars"])
        if len(body) > 300 and about(topic, f"{hit['title']}\n{body}", cfg):
            path = urllib.parse.quote(hit["title"].replace(" ", "_"))
            found.append({"kind": "article", "title": hit["title"], "url": f"https://{host}/wiki/{path}", "site": host,
                          "licence": "CC BY-SA 4.0", "question": "", "body": body})
            # exercises sit at the end of long pages, so they are read from the whole page
            for head, question, answer in practice(to_markdown(source, len(source)))[: cfg["exercises_per_page"]]:
                found.append({"kind": "qa", "title": f"{head}: {hit['title']}", "url": f"https://{host}/wiki/{path}#{urllib.parse.quote(head)}",
                              "site": host, "licence": "CC BY-SA 4.0", "question": question[: cfg["max_chars"]], "body": answer[: cfg["max_chars"]]})
        if sum(f["kind"] == "article" for f in found) >= cfg["pages_per_wiki"]:
            break
    return found


def _stack(site: str, topic: str, context: str, cfg: dict[str, Any]) -> list[dict[str, str]]:
    api = "https://api.stackexchange.com/2.3/"
    asked = get_json(api + "search/advanced?" + urllib.parse.urlencode(
        {"q": " ".join(words(topic, cfg)) or topic, "site": site, "accepted": "True", "sort": "relevance", "order": "desc", "pagesize": 8, "filter": "withbody"}), cfg)
    chosen = [q for q in asked.get("items", [])
              if fits(topic, context, q, cfg)][: cfg["answers_per_site"]]
    if not chosen:
        return []
    ids = ";".join(str(q["accepted_answer_id"]) for q in chosen)
    answers = get_json(api + f"answers/{ids}?" + urllib.parse.urlencode({"site": site, "filter": "withbody"}), cfg)
    by_id = {a["answer_id"]: a for a in answers.get("items", [])}
    out = []
    for q in chosen:
        answer = by_id.get(q["accepted_answer_id"])
        if answer:
            out.append({"kind": "qa", "title": html.unescape(q["title"]), "url": q["link"], "site": f"{site} (Stack Exchange)",
                        "licence": "CC BY-SA 4.0", "question": to_markdown(q["body"], cfg["max_chars"]),
                        "body": to_markdown(answer["body"], cfg["max_chars"])})
    return out


def find(topic: str, course: str, parents: str, cfg: dict[str, Any]) -> list[dict[str, str]]:
    query = f"{topic} {course}".strip()
    jobs = [(_wiki, host) for host in cfg["wikis"]] + [(_stack, site) for site in cfg["stack_sites"]]
    found: list[dict[str, str]] = []
    reached = False
    wait = 0
    for job, where in jobs:
        try:
            found += job(where, topic, query if job is _wiki else f"{course} {parents}", cfg)
            reached = True
        except urllib.error.HTTPError as e:  # a site refusing is not the same as being offline
            reached = True
            if e.code in (429, 503):
                after = e.headers.get("retry-after", "") if e.headers else ""
                wait = max(wait, int(after) if after.isdigit() else cfg["offline_seconds"])
        except (OSError, ValueError, KeyError):
            continue
    if not reached:
        raise Offline
    if wait:
        raise Busy(found, wait)
    return found
