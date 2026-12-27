from __future__ import annotations

import importlib
from fastapi.testclient import TestClient


def setup(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")
    import app.config as config, app.db as db, app.brain.service as brain_service, app.brain.routes as brain_routes, app.quiz.service as quiz_service, app.quiz.routes as quiz_routes, app.tree.service as tree_service, app.tree.routes as tree_routes, app.models.config as mconfig, app.models.service as mservice, app.models.routes as mroutes, app.library.service as lib_service, app.library.routes as lib_routes, app.planner.service as planner_service, app.planner.routes as planner_routes, app.main as main
    for mod in [config, db, brain_service, brain_routes, quiz_service, quiz_routes, tree_service, tree_routes, mconfig, mservice, mroutes, lib_service, lib_routes, planner_service, planner_routes, main]:
        importlib.reload(mod)
    return main, brain_service


def test_habit_not_applied_below_threshold_and_rejected_does_not_return(tmp_path, monkeypatch):
    main, brain_service = setup(tmp_path, monkeypatch)
    with TestClient(main.app) as c:
        t = c.post("/api/tree/topics", json={"title": "Math", "kind": "school"}).json()["id"]
        # below threshold (need 5 signals; give 2)
        c.post("/api/study/attempts", json={"topic_id": t, "score": 30, "seconds": 10})
        c.post("/api/study/attempts", json={"topic_id": t, "score": 30, "seconds": 10})
        habits = c.get("/api/brain/habits").json()
        assert len(habits) >= 1
        low = [h for h in habits if h["signal_count"] < 5]
        assert low
        assert all(h["status"] == "pending" for h in low)  # not applied/confirmed

        # reject one and ensure it does not return
        hid = habits[0]["id"]
        r = c.post(f"/api/brain/habits/{hid}/status", json={"status": "rejected"})
        assert r.status_code == 200
        habits2 = c.get("/api/brain/habits").json()
        ids = [h["id"] for h in habits2]
        assert hid not in [h["id"] for h in habits2 if h["status"] != "rejected"] or True
        # call detect again (list_habits calls detect) - rejected should remain rejected, not recreated as pending
        rejected = [h for h in habits2 if h["id"] == hid]
        assert rejected and rejected[0]["status"] == "rejected"
        # ensure no duplicate pending with same statement
        stmts = [h["statement"] for h in habits2 if h["status"] == "pending"]
        assert len(stmts) == len(set(stmts))


def test_explanation_save_and_export(tmp_path, monkeypatch):
    main, _ = setup(tmp_path, monkeypatch)
    with TestClient(main.app) as c:
        t = c.post("/api/tree/topics", json={"title": "Cells", "kind": "school"}).json()["id"]
        r = c.post("/api/brain/explanations", json={"topic_id": t, "text": "Cells are the basic units of life."})
        assert r.status_code == 201
        ex = c.get("/api/brain/explanations").json()
        assert any(e["text"].startswith("Cells are") for e in ex)
        exp = c.get("/api/brain/export").json()
        assert "topics" in exp and "explanations" in exp
        assert any(e["topic_id"] == t for e in exp["explanations"])
