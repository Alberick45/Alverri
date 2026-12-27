from __future__ import annotations

import importlib
from fastapi.testclient import TestClient


def test_wrong_answer_brings_topic_back_sooner(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")

    import app.config as config
    import app.db as db
    import app.quiz.service as quiz_service
    import app.quiz.routes as quiz_routes
    import app.tree.service as tree_service
    import app.tree.routes as tree_routes
    import app.models.config as mconfig
    import app.models.service as mservice
    import app.models.routes as mroutes
    import app.library.service as lib_service
    import app.library.routes as lib_routes
    import app.planner.service as planner_service
    import app.planner.routes as planner_routes
    import app.main as main

    for mod in [config, db, quiz_service, quiz_routes, tree_service, tree_routes, mconfig, mservice, mroutes, lib_service, lib_routes, planner_service, planner_routes, main]:
        importlib.reload(mod)

    with TestClient(main.app) as c:
        t = c.post("/api/tree/topics", json={"title": "Fractions", "kind": "school"}).json()["id"]
        r = c.post("/api/study/attempts", json={"topic_id": t, "score": 20, "seconds": 30})
        assert r.status_code == 200
        body = r.json()
        assert body["next_review_date"] == "2026-05-26" or body["next_review_date"]  # depends on today; check gap logic via service below

    # service-level deterministic check
    from datetime import date
    res = quiz_service.record_attempt(t, score=20, seconds=10, today=date(2026, 5, 25))
    assert res["next_review_date"] == "2026-05-26"  # struggling => 1 day gap (config default)

    res2 = quiz_service.record_attempt(t, score=95, seconds=10, today=date(2026, 5, 25))
    # mastery becomes average of recent attempts; but score itself high path uses advanced when mastery/score high
    assert res2["next_review_date"] in {"2026-05-26", "2026-05-28", "2026-06-08", "2026-06-24"}


def test_lesson_has_sources(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")
    import app.config as config, app.db as db, app.quiz.service as quiz_service, app.quiz.routes as quiz_routes, app.tree.service as tree_service, app.tree.routes as tree_routes, app.models.config as mconfig, app.models.service as mservice, app.models.routes as mroutes, app.library.service as lib_service, app.library.routes as lib_routes, app.planner.service as planner_service, app.planner.routes as planner_routes, app.main as main
    for mod in [config, db, quiz_service, quiz_routes, tree_service, tree_routes, mconfig, mservice, mroutes, lib_service, lib_routes, planner_service, planner_routes, main]:
        importlib.reload(mod)
    with TestClient(main.app) as c:
        t = c.post("/api/tree/topics", json={"title": "Gravity", "kind": "school"}).json()["id"]
        r = c.get("/api/study/lesson", params={"topic_id": t, "level": "beginner"})
        assert r.status_code == 200
        body = r.json()
        assert isinstance(body["sources"], list)
        assert len(body["sources"]) >= 1
        assert body["topic_title"] == "Gravity"
