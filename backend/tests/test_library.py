from __future__ import annotations

import os
import importlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


def snapshot(paths: list[Path]) -> dict[str, tuple[int, int]]:
    return {str(p): (p.stat().st_mtime_ns, p.stat().st_size) for p in paths}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")

    import app.config as config
    import app.db as db
    import app.library.service as lib_service
    import app.library.routes as lib_routes
    import app.tree.service as tree_service
    import app.tree.routes as tree_routes
    import app.models.config as mconfig
    import app.models.service as mservice
    import app.models.routes as mroutes
    import app.main as main

    for mod in [config, db, lib_service, lib_routes, tree_service, tree_routes, mconfig, mservice, mroutes, main]:
        importlib.reload(mod)

    with TestClient(main.app) as c:
        yield c


def test_index_search_and_read_only(client, tmp_path):
    c = client
    folder = tmp_path / "notes"
    folder.mkdir()
    f1 = folder / "algebra.md"
    f1.write_text("# Algebra\nFractions are parts of a whole.\n", encoding="utf-8")
    f2 = folder / "biology.txt"
    f2.write_text("Cells are the basic unit of life.\n", encoding="utf-8")

    before = snapshot([f1, f2])

    r = c.post("/api/library/folders", json={"path": str(folder)})
    assert r.status_code == 201
    folder_id = r.json()["id"]

    r = c.post(f"/api/library/folders/{folder_id}/index")
    assert r.status_code == 200
    body = r.json()
    assert body["scanned"] == 2
    assert body["indexed"] == 2

    # search returns file and section
    r = c.get("/api/library/search", params={"q": "Fractions"})
    assert r.status_code == 200
    hits = r.json()
    assert any(h["title"] == "algebra.md" and "Algebra" in (h["page_or_section"] or "") for h in hits)
    assert any("Fractions" in (h["snippet"] or "") for h in hits)

    # reindex only changed files
    r = c.post(f"/api/library/folders/{folder_id}/index")
    assert r.status_code == 200
    body2 = r.json()
    assert body2["indexed"] == 0
    assert body2["skipped"] == 2

    f2.write_text("Cells are the basic unit of life. Mitochondria make energy.\n", encoding="utf-8")
    r = c.post(f"/api/library/folders/{folder_id}/index")
    body3 = r.json()
    assert body3["indexed"] == 1
    assert body3["skipped"] == 1

    after = snapshot([f1, f2])
    # source notes must not be modified by indexing/search (content/metadata unchanged by us; f2 changed only by test)
    assert before[str(f1)] == after[str(f1)]
    # f2 was intentionally modified by the test, so only assert it was not modified by the index call itself:
    # re-snapshot around a no-op index
    before_noop = snapshot([f1, f2])
    c.post(f"/api/library/folders/{folder_id}/index")
    c.get("/api/library/search", params={"q": "Cells"})
    after_noop = snapshot([f1, f2])
    assert before_noop == after_noop


def test_pick_folder_cancelled(client, monkeypatch):
    c = client
    import app.library.routes as routes
    monkeypatch.setattr(routes, "pick_folder", lambda: None)
    r = c.post("/api/library/folders/pick")
    assert r.status_code == 200
    assert r.json() == {"path": None, "cancelled": True}

def test_removed_file_stays_removed_after_reindex_and_disk_unchanged(client, tmp_path):
    c = client
    folder = tmp_path / "notes"
    folder.mkdir()
    f1 = folder / "keep.md"
    f1.write_text("Alpha topic appears here.\n", encoding="utf-8")
    before = snapshot([f1])

    r = c.post("/api/library/folders", json={"path": str(folder)})
    folder_id = r.json()["id"]
    c.post(f"/api/library/folders/{folder_id}/index")
    res = c.get("/api/library/resources").json()
    rid = [x["id"] for x in res if x["title"] == "keep.md"][0]

    d = c.patch(f"/api/library/resources/{rid}/status", json={"status": "removed"})
    assert d.status_code == 200
    assert d.json()["status"] == "removed"

    c.post(f"/api/library/folders/{folder_id}/index")
    res2 = c.get("/api/library/resources").json()
    assert all(x["id"] != rid for x in res2)
    hits = c.get("/api/library/search", params={"q": "Alpha"}).json()
    assert all(h["resource_id"] != rid for h in hits)
    assert snapshot([f1]) == before


def test_overlapping_folder_rejected(client, tmp_path):
    c = client
    root = tmp_path / "notes"
    child = root / "slides"
    child.mkdir(parents=True)
    (child / "a.txt").write_text("hello", encoding="utf-8")
    assert c.post("/api/library/folders", json={"path": str(root)}).status_code == 201
    r = c.post("/api/library/folders", json={"path": str(child)})
    assert r.status_code == 400
    assert "overlaps" in r.json()["detail"].lower()
