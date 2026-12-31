from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .backup.routes import router as backup_router
from .brain.routes import router as brain_router
from .browser.routes import router as browser_router
from .config import settings
from .find import router as find_router
from .db import apply_migrations
from .imports.routes import router as imports_router
from .library import copies as library_copies
from .library.routes import router as library_router
from .models.routes import router as models_router
from .notes.routes import router as notes_router
from .planner.extra_routes import router as life_router
from .profiles import ProfileMiddleware, all_profiles, use as use_profile
from .profiles import router as profiles_router
from .planner.routes import router as planner_router
from .planner.task_routes import router as planner_task_router
from .quiz.course_routes import router as course_quiz_router
from .quiz.routes import router as quiz_router
from .reminders import service as reminders
from .reminders.routes import router as reminders_router
from .handoff.routes import router as handoff_router
from .vault.routes import router as vault_router
from .webstudy import worker as web_worker
from .webstudy.routes import router as web_router
from .research.routes import router as research_router
from .samples.routes import router as samples_router
from .tree import enrol, sorting
from .tree.routes import router as tree_router

app = FastAPI(title="Alverri API", version="0.3.0")

app.add_middleware(ProfileMiddleware)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_hosts.split(","))
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    for person in all_profiles():
        with use_profile(person["id"]):
            apply_migrations()
            library_copies.relocate()
            sorting.sort_topics()
            enrol.fill_empty()
            reminders.resync_in_background()
    web_worker.start()


@app.on_event("shutdown")
def on_shutdown() -> None:
    web_worker.stop()


app.include_router(profiles_router)
app.include_router(tree_router)
app.include_router(browser_router)
app.include_router(find_router)
app.include_router(models_router)
app.include_router(library_router)
app.include_router(planner_router)
app.include_router(life_router)
app.include_router(planner_task_router)
app.include_router(quiz_router)
app.include_router(course_quiz_router)
app.include_router(brain_router)
app.include_router(imports_router)
app.include_router(research_router)
app.include_router(handoff_router)
app.include_router(vault_router)
app.include_router(backup_router)
app.include_router(notes_router)
app.include_router(web_router)
app.include_router(samples_router)
app.include_router(reminders_router)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "alverri-backend"}


# the built screens, served from here so everyday use needs no second server
_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


@app.get("/{path:path}", include_in_schema=False)
def screens(path: str) -> FileResponse:
    if path.startswith("api/") or not (_DIST / "index.html").is_file():
        raise HTTPException(status_code=404, detail="Not found")
    target = (_DIST / path).resolve()
    inside = target.is_relative_to(_DIST.resolve()) and target.is_file()
    return FileResponse(target if inside else _DIST / "index.html")
