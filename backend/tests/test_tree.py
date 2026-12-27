from __future__ import annotations

import os
import sqlite3

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")

    # reload config/settings and app modules so they pick up env
    import importlib
    import app.config as config
    import app.db as db
    import app.tree.service as tree_service
    import app.tree.routes as tree_routes
    import app.main as main

    importlib.reload(config)
    importlib.reload(db)
    importlib.reload(tree_service)
    importlib.reload(tree_routes)
    importlib.reload(main)

    with TestClient(main.app) as c:
        yield c, db_path


def test_topic_can_have_two_parents_and_data_persists(client):
    c, db_path = client

    r = c.post("/api/tree/topics", json={"title": "Programming", "kind": "school"})
    assert r.status_code == 201
    programming = r.json()["id"]

    r = c.post("/api/tree/topics", json={"title": "Design", "kind": "school"})
    assert r.status_code == 201
    design = r.json()["id"]

    r = c.post("/api/tree/topics", json={"title": "UI", "kind": "school"})
    assert r.status_code == 201
    ui = r.json()["id"]

    r = c.post("/api/tree/links", json={"parent_id": programming, "child_id": ui})
    assert r.status_code == 201
    r = c.post("/api/tree/links", json={"parent_id": design, "child_id": ui})
    assert r.status_code == 201

    tree = c.get("/api/tree").json()
    ui_node = next(t for t in tree["topics"] if t["id"] == ui)
    assert sorted(ui_node["parent_ids"]) == sorted([programming, design])

    # persists across restart (new connection)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    rows = conn.execute("SELECT parent_id, child_id FROM topic_link WHERE child_id = ? ORDER BY parent_id", (ui,)).fetchall()
    conn.close()
    assert [(r["parent_id"], r["child_id"]) for r in rows] == sorted([(programming, ui), (design, ui)])


def test_cycle_is_refused(client):
    c, _ = client
    a = c.post("/api/tree/topics", json={"title": "A", "kind": "personal"}).json()["id"]
    b = c.post("/api/tree/topics", json={"title": "B", "kind": "personal"}).json()["id"]
    c1 = c.post("/api/tree/topics", json={"title": "C", "kind": "personal"}).json()["id"]

    assert c.post("/api/tree/links", json={"parent_id": a, "child_id": b}).status_code == 201
    assert c.post("/api/tree/links", json={"parent_id": b, "child_id": c1}).status_code == 201

    # would create cycle c1 -> a (a is ancestor of c1)
    r = c.post("/api/tree/links", json={"parent_id": c1, "child_id": a})
    assert r.status_code == 409
    assert "cycle" in r.json()["detail"].lower()
