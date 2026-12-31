from __future__ import annotations

from contextlib import closing
from datetime import date, timedelta
from typing import Any
from urllib.parse import unquote

from ..db import connect
from ..textmatch import where
from ..planner import service as planner
from ..tree import service as tree
from . import sources
from .config import load


def enabled() -> bool:
    with closing(connect()) as conn:
        row = conn.execute("SELECT value FROM web_setting WHERE key = 'enabled'").fetchone()
    return bool(row) and row["value"] == "1"


def set_enabled(on: bool) -> None:
    with closing(connect()) as conn, conn:
        conn.execute("INSERT INTO web_setting (key, value) VALUES ('enabled', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", ("1" if on else "0",))


def _ordered() -> list[dict[str, Any]]:
    """Today's topics first, then everything under them, then the rest."""
    data = tree.get_tree()
    live = {t["id"]: t for t in data["topics"] if t["status"] not in ("archived", "deleted")}
    chosen = sorted(planner.list_activities(date.today().isoformat()), key=lambda a: not a["picked"])  # your own picks lead
    queue = list(dict.fromkeys(a["topic_id"] for a in chosen if a["topic_id"]))
    for parent in queue:  # grows while we walk it, so deeper subtopics follow
        queue += [e["child_id"] for e in data["links"] if e["parent_id"] == parent and e["child_id"] not in queue]
    ids = dict.fromkeys(queue + list(live))
    return [_with_parents(live[i], data) for i in ids if i in live]


def _with_parents(topic: dict[str, Any], data: dict[str, Any]) -> dict[str, Any]:
    above = {e["parent_id"] for e in data["links"] if e["child_id"] == topic["id"]}
    return {**topic, "parents": " ".join(t["title"] for t in data["topics"] if t["id"] in above)}


def waiting() -> list[dict[str, Any]]:
    cfg = load()
    stale = (date.today() - timedelta(days=cfg["refresh_days"])).isoformat()
    with closing(connect()) as conn:
        checked = {r["topic_id"] for r in conn.execute("SELECT topic_id FROM web_topic WHERE checked_on > ?", (stale,))}
    return [t for t in _ordered() if t["id"] not in checked]


def next_topic() -> dict[str, Any] | None:
    cfg = load()
    with closing(connect()) as conn:
        today = conn.execute("SELECT count(*) FROM web_topic WHERE checked_on = ?", (date.today().isoformat(),)).fetchone()[0]
    queue = waiting() if today < cfg["daily_topics"] else []
    return queue[0] if queue else None


def study(topic: dict[str, Any]) -> int:
    """Fetch lessons for one topic and keep the new ones. Returns how many were added."""
    cfg = load()
    try:
        found = sources.find(topic["title"], topic.get("course_title") or "", topic.get("parents", ""), cfg)
    except sources.Busy as busy:
        _save(topic["id"], busy.found, finished=False)  # keep what arrived; try the topic again later
        raise
    return _save(topic["id"], found, finished=True)


def _save(topic_id: int, found: list[dict[str, str]], finished: bool) -> int:
    added = 0
    with closing(connect()) as conn, conn:
        for f in found:
            new = conn.execute(
                "INSERT OR IGNORE INTO web_lesson (topic_id, kind, title, url, site, licence, question, body, converter) VALUES (?,?,?,?,?,?,?,?,?)",
                (topic_id, f["kind"], f["title"], f["url"], f["site"], f["licence"], f["question"], f["body"], sources.CONVERTER)).rowcount
            added += new
            if not new:  # already kept: take the better reading of it
                conn.execute("UPDATE web_lesson SET question = ?, body = ?, converter = ? WHERE topic_id = ? AND url = ? AND converter < ?",
                             (f["question"], f["body"], sources.CONVERTER, topic_id, f["url"], sources.CONVERTER))
        if finished:
            mark(conn, topic_id)
    return added


def repair(topic_id: int | None = None) -> int:
    """Read one outdated wiki page again, for one topic or any. Returns how many lessons changed; -1 if none is outdated."""
    cfg = load()
    wikis = cfg["wikis"]
    marks = ",".join("?" * len(wikis))
    where = f"hidden = 0 AND converter < ? AND site IN ({marks})" + ("" if topic_id is None else " AND topic_id = ?")
    values = [sources.CONVERTER, *wikis] + ([] if topic_id is None else [topic_id])
    with closing(connect()) as conn:
        row = conn.execute(f"SELECT url, site FROM web_lesson WHERE {where} ORDER BY id LIMIT 1", values).fetchone()
    if not row:
        return -1
    base = row["url"].split("#")[0]
    records = sources.wiki_page(row["site"], unquote(base.split("/wiki/", 1)[1]).replace("_", " "), cfg)
    changed = 0
    with closing(connect()) as conn, conn:
        for f in records:
            changed += conn.execute("UPDATE web_lesson SET question = ?, body = ?, converter = ? WHERE url = ?",
                                    (f["question"], f["body"], sources.CONVERTER, f["url"])).rowcount
        # a section or page that has gone keeps its old text and is not asked for again
        conn.execute("UPDATE web_lesson SET converter = ? WHERE url = ? OR substr(url, 1, ?) = ?",
                     (sources.CONVERTER, base, len(base) + 1, base + "#"))
    return changed


def repair_topic(topic_id: int) -> int:
    total = 0
    while (changed := repair(topic_id)) >= 0:
        total += changed
    return total


def mark(conn, topic_id: int) -> None:
    conn.execute("INSERT INTO web_topic (topic_id, checked_on) VALUES (?, ?) ON CONFLICT(topic_id) DO UPDATE SET checked_on = excluded.checked_on",
                 (topic_id, date.today().isoformat()))


def give_up(topic_id: int) -> None:
    with closing(connect()) as conn, conn:
        mark(conn, topic_id)


def study_topic(topic_id: int) -> int:
    data = tree.get_tree()
    topic = next((t for t in data["topics"] if t["id"] == topic_id), None)
    if not topic:
        raise ValueError("That topic no longer exists.")
    return study(_with_parents(topic, data))


def lessons(topic_id: int) -> list[dict[str, Any]]:
    wikis = load()["wikis"]
    with closing(connect()) as conn:
        rows = conn.execute("SELECT * FROM web_lesson WHERE topic_id = ? AND hidden = 0 ORDER BY kind, id", (topic_id,)).fetchall()
    return [{**dict(r), "outdated": r["site"] in wikis and r["converter"] < sources.CONVERTER} for r in rows]


def hide(lesson_id: int) -> None:
    with closing(connect()) as conn, conn:
        conn.execute("UPDATE web_lesson SET hidden = 1 WHERE id = ?", (lesson_id,))


def overview() -> dict[str, Any]:
    cfg = load()
    with closing(connect()) as conn:
        count = conn.execute("SELECT count(*) FROM web_lesson WHERE hidden = 0").fetchone()[0]
    queue = waiting()
    return {"enabled": enabled(), "lessons": count, "waiting": len(queue), "next": [" ".join(t["title"].split()) for t in queue[:5]],
            "sites": cfg["wikis"] + [f"Stack Exchange: {s}" for s in dict.fromkeys(cfg["stack_sites"] + [s for g in cfg.get("stack_by_course", {}).values() for s in g])]
            + (["YouTube"] if sources.video_key() else [])}


def search(words: list[str], every: bool, limit: int) -> list[dict[str, Any]]:
    test, params = where("title || ' ' || question || ' ' || body", words, every)
    with closing(connect()) as conn:
        rows = conn.execute(f"SELECT topic_id, title, question || ' ' || body AS text FROM web_lesson WHERE hidden = 0 AND {test} ORDER BY (lower(title) LIKE ?) DESC, id LIMIT ?",
                            (*params, f"%{words[0]}%", limit)).fetchall()
    return [dict(r) for r in rows]
