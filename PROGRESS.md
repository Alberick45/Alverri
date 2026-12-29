# Progress
| Step | Status | Notes |
|---|---|---|
| 00 inspect | done | Pack merged to root (kept existing AGENTS/START-HERE). Python not on `python` alias but `py` (3.14.3) works; Node v24.13.1; npm 11.8.0; git 2.53.0 (repo not initialized). No app code existed; Stitch mockups + design system used as visual reference. |
| 01 skeleton | done | Backend (FastAPI, /api/health) + frontend (Vite/React/TS) scaffolded. 4 screens + sidebar + health pill. Tokens/animations based on Stitch design system. One-command dev: `run-dev.cmd` / `py scripts/dev.py`. |
| 02 data and tree | done | SQLite migrations + tree service/API. Topics support multiple parents; cycle links refused (409). Data persists in `backend/data/alverri.db`. Tree UI can add courses/topics and link parents. |
| 03 model layer | done | One `generate(task,input)` interface with validated schemas (`lesson`, `quiz_question`, `ping`). Adapters: fake (default), ollama (local), gemini/anthropic (online; config-driven model IDs). `local_only=true` blocks online. Prompts in `backend/app/models/prompts/`. |
| 04 notes library | done | Read-only folder indexing (PDF/DOCX/MD/TXT) into SQLite + FTS5. Search returns file + page/section + snippet. Reindex skips unchanged files (hash/mtime/size). UI: add folder path, index/reindex, search, link file to topic. |
| 05 planner | done | Planner builds daily plan from weak/due/new topics + credits; each activity has reason; reshuffle + mark-done endpoints/UI; session minutes respected. |
| 06 study and quiz | done | Study API: lesson+quiz from model layer with sources, attempt recording, mastery/next-review update. Wrong answer schedules sooner. Study room UI: level/simpler/harder, quiz feedback, writing/design checklist. |
| 07 brain | done | Explanations saved per topic. Habits detected from signals (pending only; never auto-applied) with confirm/reject; rejected habits not recreated. Export-all JSON endpoint/UI. |
| 08 seasons and polish | done | Header scene banner with selector (auto/calm/harmattan/rain/snow/autumn/exams), country/date/exam override, local persistence, and Reduced motion toggle (also respects prefers-reduced-motion). |

## Latest (01-skeleton)
- Changed: merged prompt pack to root (`config/`, `docs/`, `prompts/`, `PROGRESS.md`, `CLAUDE.md`); added `.gitignore`, `.env.example`, `README.md`, `run-dev.cmd`, `scripts/dev.py`; scaffolded `backend/` (FastAPI app, config from env, `/api/health`, module folders) and `frontend/` (Vite+React+TS, router, 4 feature screens, shared layout/icons, design tokens + animated ambient UI, Alverri icon).
- How to test: `py -m pip install -r backend/requirements.txt` then `cd frontend && npm install`; from root run `.\run-dev.cmd` (or `py scripts/dev.py`). Open http://127.0.0.1:5173 — all 4 screens load and status pill shows "Backend connected" (backend http://127.0.0.1:8000/api/health).
- Verified: `py -c "from app.main import app; ... /api/health"` => 200 ok; `npm run build` passes.
- Left: init git + first commit (user decision); start prompt 02 (data & tree) when asked.
## Latest (02-data-tree)
- Changed: added `backend/app/db.py` (SQLite path resolve, migrations runner) + `backend/app/migrations/001_init.sql` (all MVP tables incl. `topic_link` many-to-many + checks); added `backend/app/tree/{service,routes}.py` (courses/topics CRUD, link/unlink, cycle detection via ancestor walk, tree read model); wired router + startup migration in `backend/app/main.py`; rebuilt `frontend/src/features/tree/TreePage.tsx` with real tree UI (add course/topic, link parent->child, render multi-parent nodes) + supporting styles.
- How to test: `cd backend; py -m pytest -q` (passes). Run app (`.\run-dev.cmd`), open Knowledge tree: add "Programming" and "Design" and "UI", link Programming->UI and Design->UI (UI shows under both / "2 parents"); try linking UI->Programming (refused as cycle). Restart app and confirm data remains (`backend/data/alverri.db`).
- Left: prompt 03 (model layer). Note: resource-folder picker (pointing Alverri at your local notes) comes with prompt 04 (notes library); schema already has `resource` table.
## Latest (03-model-layer)
- Changed: added model layer (`backend/app/models/{config,types,service,fake,ollama,online,routes}.py` + prompts) with single `generate(task,input)` returning validated output; provider/model read from `config/models.toml`; `local_only=true` blocks online providers; default `fake` works with no key. Wired `/api/models/status` and `/api/models/generate`. Tree UI upgraded for big trees (search, collapse/expand, focus, multi-parent chips) and added gentle snow/ambient animation + tree grow-in (respects reduced motion).
- How to test: `cd backend; py -m pytest -q` (5 passed). Run app; Knowledge tree now supports search/collapse for large trees. Confirm model layer: `GET /api/models/status` shows fake/local_only; `POST /api/models/generate` with task `ping` returns provider fake. Set `provider="gemini"` with `local_only=true` => generate returns 403; set `local_only=false` + real model/key to use online.
- Left: prompt 04 (notes library / resource folders, read-only). Then 05 planner.
## Latest (04-library)
- Changed: fixed `run-dev.cmd` to `cd /d "%~dp0"` (works from any cwd). Added library module (`backend/app/library/{service,routes}.py`) + migration `002_library.sql` (folders/resources/chunks/FTS/topic_resource). Indexes PDF/DOCX/MD/TXT read-only; reindexes only changed files (mtime/size/hash); search returns file + page/section + snippet. Added Knowledge Tree "Notes library" panel (add folder path, index/reindex, search, link file to topic).
- How to test: `cd backend; py -m pytest -q` (6 passed, includes read-only/no-modify proof). Run app, open Knowledge tree, paste a local notes folder path, Add & index, search a term (see file + section/snippet), reindex (skips unchanged). Link a file to a topic.
- Note: folder is picked by pasting a path (local web app constraint; still read-only, user-chosen). You can point multiple folders.
- Left: prompt 05 (planner).
## Latest (05-planner)
- Changed: added planner module (`backend/app/planner/{config,service,routes}.py`) that computes topic states (new/weak/due via attempts + `config/learner.toml`), builds a plan that fits `minutes_available`, stores activities, supports reshuffle and mark-done. Today page now shows real plan items, reason per activity, minutes control, reshuffle, and mark-done. Also added native "Choose folder" picker for notes library.
- How to test: `cd backend; py -m pytest -q` (10 passed). Run app, add topics (and optionally attempts later), open Today, set minutes, click Reshuffle, Mark done. Check `/api/planner/today?minutes_available=40`.
- Left: prompt 06 (study & quiz).
## Latest (06-study-quiz)
- Changed: added study/quiz module (`backend/app/quiz/{service,routes}.py`, migration `003_study.sql` topic_progress). Lesson/quiz generation uses model layer and includes sources (linked notes; fallback message when none). Attempts stored and update mastery + next_review_date; wrong/weak answers schedule sooner. Study room UI: topic/level picker, lesson, Simpler/Harder, quick quiz with answer feedback, next review/mastery shown, writing/design checklist.
- How to test: `cd backend; py -m pytest -q` (12 passed). Run app, add topic (+ optionally link notes), open Study room, make lesson (see Sources), take quiz (wrong answer shows sooner next review), try Simpler/Harder.
- Left: prompt 07 (brain).
## Latest (07-brain)
- Changed: added brain module (`backend/app/brain/{service,routes}.py`) for explanations (per topic), habit detection from attempt signals (pending; no auto-apply even above threshold), confirm/reject status (rejected not recreated), and export-all JSON. Brain UI: save explanation, list explanations, habit confirm/reject, export download.
- How to test: `cd backend; py -m pytest -q` (14 passed). Run app, go to My brain, save an explanation, do a few quizzes then refresh habits, confirm/reject; rejected stays rejected. Click Export my data.
- Left: prompt 08 (seasons and polish).
## Latest (08-seasons-polish)
- Changed: added `SceneBanner` on Today with scene selector (auto/calm/harmattan/rain/snow/autumn/exams), country/date/exam-season inputs, auto-selection by country/date/exam, previewable scenes, and a "Reduced motion" toggle (persists; disables animations). Polished styles/animation consistency across panels.
- How to test: run app, open Today, switch scenes/country/date/exam and toggle Reduced motion. Confirm animations stop when Reduced motion is on (and OS reduced-motion is respected).
- Notes: weather API left optional/off by default per prompt.

## Follow-up fixes (post-08)
- Changed (git/setup): `.gitignore` now also excludes `alverri-prompts.zip` and extracted `alverri-prompts/`; verified `.env`, `backend/data/`, `node_modules/`, prompt zip/folder are ignored. Initialized git and made first commit.
- Changed (scene animation): cause was `alverri.reducedMotion` persisted in localStorage and/or OS `prefers-reduced-motion` applying the `.reduce-motion`/media rule that disables animations (`animation: none !important`); Harmattan dust was also too subtle (small, low-opacity, tiny drift). Fix: detect OS reduced-motion on initial load, keep reduced-motion working (class + CSS rule), show “Animations paused (reduced motion)” in UI when on, and make Harmattan dust clearly visible (larger/stronger drifting dust streaks). Rain/snow/autumn layers remain animated when reduced motion is off.
- Changed (library): index progress now includes current file; Library panel groups indexed files by source folder and adds folder/type filters + sort (folder/name/recent). Backend `list_resources()` returns folder/relative path/ext metadata (read-only; no note files modified).
- Changed (open linked files): `GET /api/library/resources/{id}/open` serves indexed files read-only (PDF inline); Library and Study room show Open buttons for linked/indexed files.
- How to test: `cd backend; py -m pytest -q`; `cd frontend; npm run build`. Run `.\run-dev.cmd`, open Today and toggle Reduced motion off then switch Snow/Rain/Harmattan (motion visible; Harmattan dust visible). Open Knowledge tree > Notes library: confirm existing `D:\studies` files grouped by folder with folder/type filters and name sort.
- Left: restart any already-running dev server to pick up backend fixes.

## Latest (09-file-picker)
- Changed: removed long indexed-file list from Knowledge tree Notes library page. Folders now show path + file count + `Choose files` + `Reindex`. Added large file-picker modal (~92vw/84vh): left folder column, right file list, search (focus on open), PDF/DOCX/MD/TXT type chips, sort by folder/name, multi-select + “Link selected” to a topic, Esc/click-backdrop closes, keyboard-focusable controls. Fixed broken separator character between file name/type (`·`). No note files modified.
- How to test: run app, open Knowledge tree > Notes library > `Choose files`, type part of a file name (e.g. “Chapter”) to filter among indexed files, select one/more, choose a topic, click Link selected. Confirm file opens via Open.
- Verified: `cd backend; py -m pytest -q` (14 passed). `cd frontend; npm run build` passes.

## Latest (file-picker popup fix)
- Cause (found before fix): the modal was rendered inside the Notes library `<section className="panel reveal d4">`. `.reveal` applies `animation: rise ...` and `@keyframes rise` uses `transform: translateY(...)`; `.panel` also has `will-change: transform`. A transformed/animated ancestor becomes the containing block for `position: fixed` descendants, so the fixed backdrop/panel anchored to that panel and appeared low/off-centre (worse when scrolled).
- Changed: render modal with `createPortal(..., document.body)`; center with fixed flex backdrop; cap to viewport (`max-height: calc(100dvh - 32px)`), keep header/footer visible, scroll only folder/file lists; lock page scroll while open; Close button is red (`.btn-danger`) top-right; Esc/backdrop close preserved.
- Verified: `cd backend; py -m pytest -q` (14 passed). `cd frontend; npm run build` passes.

## Latest (12-courses-and-files)
- Changed: added migration `004_course_file_management.sql` (course/resource status + `course_resource` links). Files can be linked to a course (and to topics); course files shown in library panel. File status actions: Done/Archive/Restore/Remove. Remove deletes only Alverri record/links/FTS chunks (never the disk file) and confirm box states this; reindex skips removed resources so they do not come back. Courses can be marked Active/Done/Archived/Deleted (delete confirms record-only). Done/archived/deleted courses are hidden from default tree/planner selection but history remains.
- How to test: run app, open Knowledge tree > Notes library, pick files and link to a course; see course files list. Archive/Restore a file; Remove a file (confirm says disk untouched) and confirm disk file still exists; reindex does not restore removed file. Mark course Done/Archived and confirm it leaves Today plan.
- Verified: `cd backend; py -m pytest -q` (14 passed). `cd frontend; npm run build` passes. Manual API smoke: link/list/archive/restore/remove kept disk file; course status updates worked.

## Latest (tree-redesign)
- Changed: redesigned Knowledge tree (UI-only) to match `alverri-tree-redesign.html` visual reference. Tree is now a connected map with rounded topic nodes, curved SVG lines, status legend (Not started/Learning/Solid), pan/drag, zoom/reset, and keyboard access (tab to nodes/map, arrows pan, +/- zoom, Enter/Space select). Clicking a topic or course opens a right panel with Study this, files/resources, Done/Archive, and red Delete. Slim header includes course chips, + Course, search, and + Add. Notes library/course files moved to new Library page (`/library`) and sidebar item; global + Add File now opens Library picker. Study room reads `?topicId=` from tree selection. Kept all existing features/data (no backend/API/data changes).
- How to test: `cd backend; py -m pytest -q`; `cd frontend; npm run build`. Run app, open Knowledge tree: confirm map+legend+pan/zoom/keyboard, click node shows right panel actions, Done/Archive/Delete behave (course status API; topic status local UI state), Study this opens Study room with topic selected. Open Library page for notes/folder indexing/linking.
- Verified: backend `16 passed, 28 warnings` (existing FastAPI deprecation warnings). Frontend build passes.
- Left: visual check at 1280x800 in browser (I cannot take screenshots in this environment).

## Latest (21-import-conversations)
- Changed: added Import conversations page (`/import`) + sidebar item. Step 1 builds a copyable prompt from choices (AI/use/scope/topic, optional existing topic names). Step 2 accepts large pasted text and .txt/.md files (500k char cap) and analyzes either sorted prompt replies (plain-code parser, no model) or raw conversations (model `import_extract` task; fake provider returns clear "real model needed" error; respects `local_only`). Step 3 shows grouped topic drafts (New/Update/Possible duplicate), merge/rename/edit/skip/include controls, warnings for cut-off/missing blocks, duplicate-import detection, apply + undo-last-import. Import stores raw batch + notes/links/questions/research items as "from AI, unchecked" (migration `006_import_ai.sql`); research items saved under topic (no research board module yet). No links fetched automatically.
- How to test: `cd backend; py -m pytest -q`; `cd frontend; npm run build`. Run app, open Import conversations, change choices and confirm prompt changes, paste sorted reply and review/apply, re-import same text (no-op), try React/ReactJS duplicate and cut-off block.
- Verified: backend `20 passed, 36 warnings` (existing FastAPI deprecation warnings). Frontend build passes.
- Left: prompt 20 research board UI/module not present; imported research is stored under topics (`topic_research_item`) and surfaced in import review, not a dedicated board yet.

## Latest (review and fix pass, 2026-12-28)
- Saved material is now visible: notes, cards, links and research show in the Study room and tree panel (imports were stored but never displayed).
- Study room: recall first (write, compare with your notes and matching pages of your files, rate yourself), self-marked question cards, add your own cards. Works without a model. Model lesson/quiz appear only when a provider is set.
- File passages are matched to the topic name (linked files first, else the library, labelled "not linked"). Unlinked passages are never sent to a model.
- Tree: Done/Archive/Delete are saved in the database (old browser-only values migrate once), hidden topics can be restored, status colours follow quiz mastery, layout centres parents on children and fits the screen.
- Planner: one block per topic, uses the Study room's review date, keeps done work on reshuffle. Block lengths are in config/learner.toml.
- Import: reads headings copied without ##, keeps code blocks, fuller prompt, near matches are never auto-merged, undo also removes the topics it created, names over 200 characters refused.
- Migration 007_topic_status.sql. Database backup taken first: backend/data/alverri.backup-2026-12-28.db.
- Ollama adapter now sends a JSON schema and context size. Tried llama3 on this laptop (CPU only): one question took 178 s and its explanation contradicted itself, so provider stays "fake".
- How to test: `cd backend; py -m pytest -q`; `cd frontend; npm run build`; restart run-dev.cmd.
- Left: research board (prompt 20), export-file import (needs a real export file), showing text before it goes to an online model, rename/unlink topics in the tree.
- Follow-up: Study room lists the matched pages openly (opens PDF at that page). Import prompt now asks for the first topic in the first reply, plus debugging details and links; pasting only the topic list says to type continue.

## Latest (subtopics, practice, research board, 2026-12-28)
- Tree: "Find topics in it" on a PDF reads its bookmarks or printed contents (no model), shows chapters and sections with pages to tick, then adds them with links. Trees over 15 topics start folded. Topics and subtopics are in the order added.
- A topic read from a file shows exactly its own pages in the Study room, with its parent and subtopics.
- Practice list per topic, built from its subtopics, pages, notes and cards; ticks and your own tasks are saved. Replaces the generic writing/design checklist (kept as a short reference underneath).
- Research board (/research): question, sources, findings, draft, imported findings to keep, .tex and .bib download. LaTeX (MiKTeX) is installed; compiling is done by you.
- Migration 008. Backup first: backend/data/alverri.backup-before-008.db.
- Left from prompt 20: OpenAlex search and read-only Zotero.

## Latest (courses from files, tree filters, 2026-12-28)
- Tree: "Sort them into courses" guesses a course for each unfiled file from its folder names; you fix names or untick, then it links the files and reads their topics in the background (no model).
- After that it is automatic: new files in folders of courses you already have are sorted after indexing, and linking a file to a course reads its topics.
- Figure captions, slide numbers and book front matter are not topics. A file with no contents page is one topic. Tutorials, quizzes and answers are linked to the course only.
- Tree filters: All, one course (opens everything under it), Research, search across all. More than five courses go in a "More courses" menu.
- New courses start with 0 credits; set credits so Today can weigh them.

## Latest (library folders, 2026-12-28)
- Folders show as one collapsible tree with subfolders; an added folder inside another appears inside it.
- Hide any folder: it leaves lists, search and course sorting. Topics already read from it stay. Restore under "Hidden folders". Migration 009.

## Latest (study with another app, 2026-12-28)
- Today and Study room: "Learn it with other tools" suggests steps (summary, sketch, video, slides, flashcards, quiz and more) by what the planner says you are doing, with the prompt, the documents to upload and where to click. You upload them yourself. Record how well you know it to schedule the next review.
- Tools, prompts, step order and page limit are in config/apps.toml.
- Not built: direct upload through the Gemini Notebook API (public preview; personal Google accounts; needs your own Google Cloud OAuth client; it adds sources but cannot make or return quizzes).

## Latest (research help and bringing answers back, 2026-12-28)
- Research board: search links filled with your question, prompts for any AI, writing guides, and a box to paste the answer back. SOURCE/FINDING lines and links are picked out.
- Anything from an AI is marked unchecked and left out of the .tex/.bib export until you confirm the source exists. Migration 010.
- Study panel: "Copy the save-back prompt" so a chat can be brought back through Import conversations.
- Prompts, search sites and guides are in config/research.toml.

## Latest (import from Research Vault, 2026-12-28)
- Research board > "Import from Research Vault": reads alverri-import.zip (manifest only), shows topics and items to tick, backs up the database, then adds sources and notes. Running it again skips what you have.
- Items with no topic (the vault's index of computer folders) are left out. Tags and dates are not carried over; the zip still has them.
- Next: Claude conversations (claude.ai export), then ChatGPT (export not received yet), Gemini last.

## Latest (run it offline from a download, 2026-12-29)
- setup.bat and start.bat: one local server serves the built screens; no Node needed with the release zip.
- Fonts are bundled, so nothing loads from the internet.
- scripts/release.py makes alverri.zip from an allow-list; data and .env are never included.
- Not done: a fully offline installer (bundled Python and packages); Mac/Linux start scripts.

