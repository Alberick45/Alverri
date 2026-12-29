from __future__ import annotations

from datetime import date

from app.planner.service import build_plan


def test_build_plan_prioritizes_weak_due_and_new():
    topics = [
        {"id": 1, "title": "Algebra", "kind": "school", "course_id": 10},
        {"id": 2, "title": "Geometry", "kind": "school", "course_id": 10},
        {"id": 3, "title": "History", "kind": "school", "course_id": 11},
        {"id": 4, "title": "Art", "kind": "personal", "course_id": None},
    ]
    # Algebra weak, Geometry due, History strong recent, Art new (no attempts)
    attempts = [
        {"id": 1, "topic_id": 1, "score": 30, "seconds": 60, "date": "2026-05-01"},
        {"id": 2, "topic_id": 1, "score": 40, "seconds": 60, "date": "2026-05-10"},
        {"id": 3, "topic_id": 2, "score": 70, "seconds": 60, "date": "2026-05-01"},  # due
        {"id": 4, "topic_id": 3, "score": 90, "seconds": 60, "date": "2026-05-20"},  # strong/recent
    ]
    credits = {10: 3, 11: 2}
    plan = build_plan(topics, attempts, credits, minutes_available=40, today=date(2026, 5, 25))

    assert sum(p["minutes"] for p in plan) <= 40
    assert sum(p["minutes"] for p in plan) >= 10
    assert all(p["reason"] for p in plan)
    top_ids = [p["topic_id"] for p in plan[:3]]
    # weak/due/new should appear before strong recent
    assert 1 in top_ids  # weak algebra
    assert 4 in top_ids or 2 in top_ids  # new art or due geometry
    assert top_ids.index(1) < len(top_ids)
    # strong recent should not dominate first slot
    assert plan[0]["topic_id"] != 3


def test_build_plan_respects_session_minutes():
    topics = [{"id": i, "title": f"T{i}", "kind": "school", "course_id": 1} for i in range(1, 6)]
    attempts = []
    credits = {1: 3}
    plan = build_plan(topics, attempts, credits, minutes_available=20, today=date(2026, 5, 25))
    assert sum(p["minutes"] for p in plan) <= 20
    assert len(plan) >= 1


def test_build_plan_empty_topics():
    plan = build_plan([], [], {}, minutes_available=30, today=date(2026, 5, 25))
    assert plan == []


def test_each_topic_is_planned_once():
    topics = [{"id": i, "title": f"T{i}", "kind": "school", "course_id": None} for i in (1, 2)]
    plan = build_plan(topics, [], {}, minutes_available=60, today=date(2026, 5, 25))
    assert sorted(p["topic_id"] for p in plan) == [1, 2]
    assert all(p["minutes"] == 25 for p in plan)
