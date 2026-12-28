from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .brain.routes import router as brain_router
from .config import settings
from .db import apply_migrations
from .imports.routes import router as imports_router
from .library.routes import router as library_router
from .models.routes import router as models_router
from .planner.routes import router as planner_router
from .quiz.routes import router as quiz_router
from .tree.routes import router as tree_router

app = FastAPI(title="Alverri API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    apply_migrations()


app.include_router(tree_router)
app.include_router(models_router)
app.include_router(library_router)
app.include_router(planner_router)
app.include_router(quiz_router)
app.include_router(brain_router)
app.include_router(imports_router)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "alverri-backend"}
