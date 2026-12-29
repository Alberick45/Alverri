from __future__ import annotations

import importlib
import time

import pytest
from fastapi.testclient import TestClient

from app.library.outline import parse_contents
from app.research.export import to_bib, to_tex


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
    import app.config, app.db, app.main
    for module in (app.config, app.db, app.main):
        importlib.reload(module)
    with TestClient(app.main.app) as c:
        yield c


def test_contents_pages_become_chapters_and_sections():
    pages = [
        "Title",
        "TABLE OF CONTENTS\n Page\nCHAPTER 1: LINEAR PROGRAMMING\nModel Formulation 1\nThe Simplex Method 2\nCHAPTER TWO: DUALITY\nDual Form 1",
        "LINEAR PROGRAMMING\nModel Formulation\ntext",
        "The Simplex Method\ntext",
        "DUALITY\nDual Form\ntext",
    ]
    got = [(e["title"], e["level"], e["page_from"]) for e in parse_contents(pages)]
    assert got == [("Linear Programming", 0, 3), ("Model Formulation", 1, 3), ("The Simplex Method", 1, 4), ("Duality", 0, 5), ("Dual Form", 1, 5)]


def test_no_contents_page_means_no_guessing():
    assert parse_contents(["just some text 4", "more"]) == []


def test_practice_is_about_this_topic_and_ticks_are_saved(client):
    parent = client.post("/api/tree/topics", json={"title": "Linear programming", "kind": "school"}).json()["id"]
    child = client.post("/api/tree/topics", json={"title": "Simplex method", "kind": "school"}).json()["id"]
    client.post("/api/tree/links", json={"parent_id": parent, "child_id": child})
    items = [i["item"] for i in client.get(f"/api/study/practice/{parent}").json()]
    assert any("Simplex method" in i for i in items)
    client.put("/api/study/practice", json={"topic_id": parent, "item": items[0], "done": True})
    client.put("/api/study/practice", json={"topic_id": parent, "item": "Do past paper 3", "custom": True})
    saved = client.get(f"/api/study/practice/{parent}").json()
    assert saved[0]["done"] and saved[-1] == {"item": "Do past paper 3", "done": False, "custom": True}


def test_research_board_exports_only_saved_data(client):
    topic = client.post("/api/tree/topics", json={"title": "Queues & delays", "kind": "research"}).json()["id"]
    source = client.post(f"/api/research/{topic}/sources", json={"title": "A 50% study", "authors": "Ama Mensah", "year": "2020"}).json()["id"]
    client.post(f"/api/research/{topic}/findings", json={"text": "Waiting falls", "source_id": source})
    bib = client.get(f"/api/research/{topic}/export.bib").text
    tex = client.get(f"/api/research/{topic}/export.tex").text
    assert f"@misc{{mensah2020-{source}," in bib and "journal" not in bib and "doi" not in bib
    assert rf"Waiting falls \cite{{mensah2020-{source}}}" in tex and r"Queues \& delays" in tex


def test_course_names_come_from_the_subject_folder():
    from app.tree.course_names import file_topic, guess_course, is_practice
    root = ["D:/studies"]
    assert guess_course("D:/studies/LEV100/CS/First Sem/APPLIED ELECTRICITY/Chapter 1.pdf", root) == "Applied Electricity"
    assert guess_course("D:/studies/LEV100/CS/First Sem/PDF UPDATED Calculus 166  2023.pdf", root) == "Calculus 166"
    assert guess_course("D:/studies/LEV100/L100 semester 2/Basic french II/kokroko french/x.pdf", root) == "Basic french II"
    assert guess_course("D:/studies/LEV100/Cybersecurity/Computing Technology/Miscellaneou/a.pdf", root) == "Computing Technology"
    assert is_practice("Tutorial 03.pdf") and not is_practice("Lecture 03.pdf")
    assert file_topic("Chapter 3.pdf", "Basic Electronics") == "Basic Electronics: Chapter 3"


def test_library_files_are_sorted_into_courses(client, tmp_path):
    from pypdf import PdfWriter
    for subject in ("Algebra", "Physics"):
        folder = tmp_path / "notes" / "First Sem" / subject
        folder.mkdir(parents=True)
        writer = PdfWriter()
        for _ in range(2 if subject == "Algebra" else 3):
            writer.add_blank_page(width=200, height=200)
        with open(folder / "Lecture 1.pdf", "wb") as f:
            writer.write(f)
    folder_id = client.post("/api/library/folders", json={"path": str(tmp_path / "notes")}).json()["id"]
    client.post(f"/api/library/folders/{folder_id}/index")
    groups = client.get("/api/tree/organise").json()["groups"]
    assert [g["name"] for g in groups] == ["Algebra", "Physics"]
    client.post("/api/tree/organise", json={"groups": [{"name": g["name"], "file_ids": [f["id"] for f in g["files"]]} for g in groups]})
    for _ in range(100):
        if not client.get("/api/tree/organise/status").json()["running"]:
            break
        time.sleep(0.1)
    courses = {c["title"]: c["id"] for c in client.get("/api/tree/courses").json()}
    topics = {t["title"]: t["course_id"] for t in client.get("/api/tree").json()["topics"]}
    assert topics == {"Algebra: Lecture 1": courses["Algebra"], "Physics: Lecture 1": courses["Physics"]}
    assert client.get("/api/tree/organise").json()["groups"] == []


def test_figures_and_slide_numbers_are_not_topics():
    from app.library.outline import topic_entries
    book = [{"title": t} for t in ("Cover", "Preface", "59.1. General", "Fig. 59.1", "Index Numbers", "Index")]
    assert [e["title"] for e in topic_entries(book)] == ["59.1. General", "Index Numbers"]
    assert topic_entries([{"title": "Slide 1"}, {"title": "Slide 2: 1NF"}, {"title": "Notes"}]) == []


def test_folders_nest_and_can_be_hidden(client, tmp_path):
    notes = tmp_path / "notes"
    (notes / "Old stuff").mkdir(parents=True)
    (notes / "keep.md").write_text("alpha topic", encoding="utf-8")
    (notes / "Old stuff" / "past.md").write_text("alpha past", encoding="utf-8")
    folder_id = client.post("/api/library/folders", json={"path": str(notes)}).json()["id"]
    client.post(f"/api/library/folders/{folder_id}/index")
    root = client.get("/api/library/tree").json()["roots"][0]
    assert root["count"] == 2 and root["children"][0]["name"] == "Old stuff"
    old = root["children"][0]["path"]
    assert client.post("/api/library/hidden", json={"path": old, "hidden": True}).status_code == 200
    tree = client.get("/api/library/tree").json()
    assert tree["roots"][0]["count"] == 1 and tree["hidden"] == [old]
    assert [r["title"] for r in client.get("/api/library/resources").json()] == ["keep.md"]
    assert [h["title"] for h in client.get("/api/library/search?q=alpha").json()] == ["keep.md"]
    assert client.post("/api/library/hidden", json={"path": str(tmp_path), "hidden": True}).status_code == 400
    client.post("/api/library/hidden", json={"path": old, "hidden": False})
    assert len(client.get("/api/library/resources").json()) == 2


def test_todays_pages_can_be_taken_elsewhere(client, tmp_path):
    import io
    from datetime import date
    from pypdf import PdfReader, PdfWriter
    writer = PdfWriter()
    for _ in range(5):
        writer.add_blank_page(width=200, height=200)
    (tmp_path / "n").mkdir()
    with open(tmp_path / "n" / "book.pdf", "wb") as f:
        writer.write(f)
    folder_id = client.post("/api/library/folders", json={"path": str(tmp_path / "n")}).json()["id"]
    client.post(f"/api/library/folders/{folder_id}/index")
    resource_id = client.get("/api/library/resources").json()[0]["id"]
    client.post(f"/api/tree/from-file/{resource_id}", json={"course_id": None, "entries": [{"title": "Queues", "level": 0, "page_from": 2, "page_to": 3}]})
    topic_id = client.get("/api/tree").json()["topics"][0]["id"]
    client.post("/api/planner/activities/custom", json={"date": date.today().isoformat(), "minutes": 15, "reason": "study", "topic_id": topic_id})
    data = client.get("/api/handoff/pack").json()
    assert data["topics"][0]["pages"] == [{"file": "book.pdf", "from": 2, "to": 3}] and data["steps"]
    assert {m["id"] for m in data["make"]} >= set(data["steps"]) and all("{topics}" in m["prompt"] for m in data["make"])
    assert client.get(f"/api/handoff/pack?topic_id={topic_id}").json()["steps"][0] == "summary"
    pdf = client.get(f"/api/handoff/pages.pdf?topic_id={topic_id}")
    assert len(PdfReader(io.BytesIO(pdf.content)).pages) == 2
    assert "## Queues" in client.get(f"/api/handoff/notes.md?topic_id={topic_id}").text


def test_ai_answers_come_back_unchecked_and_stay_out_of_the_export(client):
    topic_id = client.post("/api/tree/topics", json={"title": "Queues", "kind": "research"}).json()["id"]
    reply = "Here you go.\n- **SOURCE:** A study | Ama Mensah | 2020 | | https://example.org/a\nFINDING: Waiting falls | 1"
    assert client.post(f"/api/research/{topic_id}/answer", json={"text": reply}).json() == {"sources": 1, "findings": 1}
    assert client.post(f"/api/research/{topic_id}/answer", json={"text": reply}).json() == {"sources": 0, "findings": 0}
    source = client.get(f"/api/research/{topic_id}").json()["sources"][0]
    assert source["unchecked"] == 1 and source["url"] == "https://example.org/a"
    assert "Waiting falls" not in client.get(f"/api/research/{topic_id}/export.tex").text
    client.put(f"/api/research/sources/{source['id']}/checked")
    assert "Waiting falls" in client.get(f"/api/research/{topic_id}/export.tex").text
    assert client.get("/api/research/helpers").json()["prompts"]
    assert client.post(f"/api/research/{topic_id}/answer", json={"text": "nothing here"}).status_code == 400


def test_research_vault_export_is_previewed_then_added(client, tmp_path):
    import json, zipfile
    items = [
        {"id": "a", "topic_id": "t", "type": "link", "title": "A page", "body": "", "url": "https://example.org"},
        {"id": "b", "topic_id": "t", "type": "note", "title": "Idea", "body": "Try a smaller antenna", "url": None},
        {"id": "c", "topic_id": None, "type": "document", "title": "indexed file", "body": "not research", "url": None},
    ]
    path = tmp_path / "export.zip"
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("manifest.json", json.dumps({"version": 1, "source_app": "research-knowledge-vault", "topics": [{"id": "t", "title": "Radios"}], "items": items}))
    preview = client.post("/api/vault/preview", json={"path": str(path)}).json()
    assert [i["id"] for i in preview[0]["items"]] == ["a", "b"] and client.get("/api/tree").json()["topics"] == []
    result = client.post("/api/vault/apply", json={"path": str(path), "item_ids": ["a", "b", "c"]}).json()
    assert (result["topics"], result["sources"], result["notes"]) == (1, 1, 1)
    again = client.post("/api/vault/apply", json={"path": str(path), "item_ids": ["a", "b"]}).json()
    assert (again["topics"], again["sources"], again["notes"], again["already"]) == (0, 0, 0, 2)
    assert client.post("/api/vault/preview", json={"path": str(tmp_path / "no.zip")}).status_code == 400
