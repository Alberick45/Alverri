from __future__ import annotations

import os
import importlib
import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")
    import app.config as config
    import app.db as db
    import app.imports.routes as routes
    import app.imports.service as service
    import app.tree.routes as tree_routes
    import app.main as main
    importlib.reload(config); importlib.reload(db); importlib.reload(service); importlib.reload(routes); importlib.reload(tree_routes); importlib.reload(main)
    with TestClient(main.app) as c:
        yield c


def sorted_text():
    return """preamble
## TOPIC: React
PARENTS: Frontend
LEVEL: beginner
SUMMARY: React builds UIs from components.
NOTES:
- Components return UI
LINKS:
- https://react.dev | docs
QUESTIONS:
- Q: What is JSX? | A: Syntax extension
NEXT:
- Build a small app
RESEARCH:
- How to test? | Use RTL | https://testing-library.com
### END TOPIC

## TOPIC: State
PARENTS: React
LEVEL: developing
SUMMARY: State changes over time.
NOTES:
- useState holds state
LINKS:
QUESTIONS:
NEXT:
RESEARCH:
### END TOPIC
ALL DONE
"""


def test_prompt_changes_with_choices(client):
    c = client
    a = c.post("/api/imports/prompt", json={"ai":"chatgpt","use":"study","scope":"conversation","topic":"React","include_existing":False}).json()["prompt"]
    b = c.post("/api/imports/prompt", json={"ai":"claude","use":"research","scope":"all","topic":"","include_existing":False}).json()["prompt"]
    assert "study" in a.lower()
    assert "research" in b.lower()
    assert "React" in a
    assert "this conversation only" in a.lower()
    assert "everything you can access" in b.lower()


def test_sorted_import_dedupes_and_links(client):
    c = client
    r = c.post("/api/imports/analyze", json={"text": sorted_text(), "use":"study"})
    assert r.status_code == 200
    data = r.json()
    assert data["format"] == "sorted"
    names = [t["name"] for t in data["topics"]]
    assert "React" in names and "State" in names
    apply1 = c.post("/api/imports/apply", json={"text": sorted_text(), "topics": data["topics"], "use_type":"study"})
    assert apply1.status_code == 200
    assert apply1.json()["status"] == "applied"
    tree = c.get("/api/tree").json()
    titles = [t["title"] for t in tree["topics"]]
    assert "React" in titles and "State" in titles
    react = next(t for t in tree["topics"] if t["title"] == "React")
    state = next(t for t in tree["topics"] if t["title"] == "State")
    assert react["id"] in state["parent_ids"]
    # second import adds nothing
    apply2 = c.post("/api/imports/apply", json={"text": sorted_text(), "topics": data["topics"], "use_type":"study"})
    assert apply2.json()["status"] == "duplicate"


def test_reactjs_duplicate_detected(client):
    c = client
    # create existing React
    c.post("/api/tree/topics", json={"title":"React","kind":"school"})
    text = """## TOPIC: ReactJS
PARENTS:
LEVEL: beginner
SUMMARY: Same topic.
NOTES:
- note
LINKS:
QUESTIONS:
NEXT:
RESEARCH:
### END TOPIC
"""
    data = c.post("/api/imports/analyze", json={"text": text, "use":"study"}).json()
    t = data["topics"][0]
    assert t["action"] in ("update","duplicate")
    assert t["existing_title"] == "React"


def test_cutoff_and_bad_block_reported(client):
    c = client
    text = """## TOPIC: SQL
PARENTS:
LEVEL: beginner
SUMMARY: Databases.
NOTES:
- select
"""
    data = c.post("/api/imports/analyze", json={"text": text, "use":"study"}).json()
    assert any("cut off" in w.lower() for w in data["warnings"])
    bad = c.post("/api/imports/analyze", json={"text":"just random chat with no headings", "use":"study"})
    # fake provider can't parse raw; should error clearly
    assert bad.status_code == 400
    assert "real model" in bad.json()["detail"].lower()
