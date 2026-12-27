# Alverri

A calm, proactive study and research companion (laptop-first). React + Vite + TypeScript frontend, Python FastAPI backend, SQLite.

## Prerequisites
- Python 3.11+ (on Windows this repo uses the `py` launcher)
- Node.js 18+ and npm

## Setup (first time)
```powershell
# backend
py -m pip install -r backend/requirements.txt

# frontend
cd frontend
npm install
```

## Run (one command)
From the repo root:
```powershell
.\run-dev.cmd
```
Or:
```powershell
py scripts/dev.py
```
This starts:
- Backend (FastAPI): http://127.0.0.1:8000  (health: `/api/health`)
- Frontend (Vite):   http://127.0.0.1:5173  (proxies `/api` to backend)

## Config
- `config/models.toml` — AI provider/model selection (default: fake/local-only).
- `config/learner.toml` — learner thresholds and session lengths.
- `.env` — local secrets/overrides (see `.env.example`). Never commit `.env`.

## Structure
- `backend/app/<module>/` — `planner`, `tree`, `quiz`, `brain`, `library`, `sources`, `models` (modules talk via service functions, not each other's tables)
- `frontend/src/features/<feature>/` — `today`, `tree`, `study`, `brain`; shared UI in `frontend/src/components/`
- `docs/` — product, architecture, data, design, learner model
- `prompts/` — build prompts (run in order)

## Notes
- The chosen notes folder is READ-ONLY; the app only reads folders the user picks.
- Runs on 127.0.0.1 only. No secrets in git.
