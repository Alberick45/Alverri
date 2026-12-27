# Architecture
Local web app. React + Vite + TypeScript frontend; Python FastAPI backend; SQLite.

| Module | Job |
|---|---|
| tree | topics and parent links |
| library | index the chosen notes folder, search it |
| sources | fetch web pages the user approves; export packs (NotebookLM, Anki CSV) |
| models | one interface to every AI provider |
| planner | choose today's activities |
| quiz | questions, attempts, mastery |
| brain | user's explanations and learner habits |

Planner and mastery are plain, testable code. The AI writes lessons, questions and feedback; it does not decide scores.
