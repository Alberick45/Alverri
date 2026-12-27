from __future__ import annotations

import os
import importlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


def write_config(path: Path, provider: str, local_only: bool) -> None:
    path.write_text(
        f"""provider = \"{provider}\"\nlocal_only = {str(local_only).lower()}\n\n[ollama]\nmodel = \"\"\n[anthropic]\nmodel = \"claude-test\"\n[gemini]\nmodel = \"gemini-test\"\n""",
        encoding="utf-8",
    )


@pytest.fixture()
def app_ctx(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    cfg_path = tmp_path / "models.toml"
    write_config(cfg_path, "fake", True)
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")

    import app.config as config
    import app.db as db
    import app.models.config as mconfig
    import app.models.service as mservice
    import app.models.routes as mroutes
    import app.tree.service as tree_service
    import app.tree.routes as tree_routes
    import app.main as main

    for mod in [config, db, mconfig, mservice, mroutes, tree_service, tree_routes, main]:
        importlib.reload(mod)

    # patch config path loader AFTER reload so it sticks
    monkeypatch.setattr(mconfig, "_config_path", lambda: cfg_path)

    return {"cfg_path": cfg_path, "main": main, "mconfig": mconfig, "mservice": mservice}


def test_fake_generate_and_no_key_needed(app_ctx):
    from fastapi.testclient import TestClient
    main = app_ctx["main"]
    with TestClient(main.app) as c:
        r = c.post("/api/models/generate", json={"task": "lesson", "input": {"topic": "Fractions", "level": "beginner", "notes": ["my notes"]}})
        assert r.status_code == 200
        body = r.json()
        assert body["output"]["title"]
        assert "Fractions" in body["output"]["title"] or "Fractions" in body["output"]["explanation"]


def test_local_only_blocks_online_provider(app_ctx, monkeypatch):
    cfg_path = app_ctx["cfg_path"]
    write_config(cfg_path, "gemini", True)
    # reload service to pick new config each call uses load_models_config (reads file) so no reload needed
    from fastapi.testclient import TestClient
    main = app_ctx["main"]
    with TestClient(main.app) as c:
        r = c.post("/api/models/generate", json={"task": "ping", "input": {"message": "hello"}})
        assert r.status_code == 403
        assert "local_only" in r.json()["detail"]


def test_switch_provider_by_config_only(app_ctx):
    cfg_path = app_ctx["cfg_path"]
    write_config(cfg_path, "fake", False)
    from fastapi.testclient import TestClient
    main = app_ctx["main"]
    with TestClient(main.app) as c:
        r = c.post("/api/models/generate", json={"task": "ping", "input": {"message": "hello"}})
        assert r.status_code == 200
        assert r.json()["output"]["provider"] == "fake"
        # switch provider in config only
        write_config(cfg_path, "ollama", True)
        r2 = c.get("/api/models/status")
        assert r2.status_code == 200
        assert r2.json()["provider"] == "ollama"
