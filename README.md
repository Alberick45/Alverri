# Alverri

A calm, proactive study and research companion (laptop-first). React + Vite + TypeScript frontend, Python FastAPI backend, SQLite.

## Use it (Windows)
1. Install Python 3.11 or newer from python.org.
2. Download `alverri.zip` from the Releases page and unzip it.
3. Double-click `setup.bat` once (needs internet to fetch the Python packages).
4. Double-click `start.bat`. Alverri opens at http://127.0.0.1:8000.

It runs on your computer only and works offline. Links to search sites and AI apps need internet when you click them.

## Your data
Everything you save is in `backend/data/` (a SQLite file and its backups). Your notes folders are only read.
To move to a new version, copy `backend/data/` into the new folder. Never upload it anywhere public.

## Optional local AI
Lessons and quiz questions can use [Ollama](https://ollama.com) on your own machine. Set the provider in `config/models.toml`.

## Develop
Needs Node.js 18+ as well. `py -m pip install -r backend/requirements.txt`, then `npm install` in `frontend/`, then `.\run-dev.cmd` (backend on 8000, screens on http://127.0.0.1:5173).
Make a release zip with `npm run build` in `frontend/`, then `py scripts/release.py`.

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
