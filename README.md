# Alverri

A study and research planner that runs on your own computer. No account, no hosting. Your files stay with you.

![A short tour of Alverri](media/tour.gif)

| Today | Study room | 3D course map |
| --- | --- | --- |
| ![Today](media/today.png) | ![Study room](media/study.png) | ![3D map](media/map.png) |

*Screenshots use made-up demo data.*

## Use it (Windows)
1. Install [Python 3.11 or newer](https://www.python.org/downloads/).
2. Download `alverri.zip` from the [Releases page](https://github.com/Alberick45/Alverri/releases) and unzip it.
3. Double-click `setup.bat` once. This needs internet to fetch the Python packages.
4. Double-click `start.bat`. Alverri opens at http://127.0.0.1:8000. Keep that window open while you use it.

To ask a question, press the little creature at the bottom right of any page (it works offline and answers questions about using the app). Its **Full guide** link explains each screen.

**Every day:** open **Reminders**, press **Add to desktop** for an icon, and set the times you want to learn.

## What it does
- **Quick to use:** Ctrl+K to jump anywhere, a focus timer, a study calendar, night and light themes.
- **Today:** a short plan with a reason for each item. Pick your own topic for the day; reshuffling keeps it.
- **Knowledge tree:** courses, topics and subtopics, read from your PDFs' contents pages, with a 3D map.
- **Library:** add your notes folders; everything is copied into `backend/data/files` (originals are never changed), searched and listed.
- **Study room:** recall, question cards, the right pages of your files, and:
  - **Interactive practice:** sample questions from your own PDF pages, graphs and tables drawn step by step for linear programming, step-through and fill-the-table from your notes, and quick checks.
  - **Lessons from the web:** step-by-step lessons and practice questions (off until you switch them on).
  - **Saved answers:** paste what another AI gave you, with tables, equations and code, or run a single-file HTML page.
  - **Other tools:** prompts and page packs to upload to NotebookLM, ChatGPT, Claude or Gemini yourself.
- **Research board:** findings as cards with keywords and a reading view, sources with titles and pictures, files and drafts, with `.tex` and `.bib` export.
- **Ask the helper:** say what you are stuck on and it finds it in your own topics, notes, lessons, research and files (no AI).
- **Import conversations:** bring back notes from AI chats.
- **Reminders:** Windows notifications at your study times, showing what is next; they work while Alverri is closed.
- **Backup & restore:** one zip with everything the app stores.

None of the built-in practice uses AI.

## Your data
Everything is saved in `backend/data/` (a SQLite file and its safety copies). Your notes folders are only read; Alverri works on its copies in `backend/data/files`.

**Upgrading:** use **Backup & restore** to export, or copy `backend/data/` into the new folder, then run `setup.bat` there. Never upload that folder or a backup zip anywhere public.

## Internet and privacy
The app works offline. It goes online only when:
- you switch on **Lessons from the web** (Today screen) or press **Look for lessons now**. Topic, course and parent-topic names are then sent to Wikipedia, Wikibooks, Wikiversity and Stack Exchange;
- you click a link to a search site or AI app;
- you set up an online model in `config/models.toml`.

It listens on 127.0.0.1 only and refuses requests addressed to any other name.

## Limits
- Made and tested on Windows 11.
- Reminders add tasks to Windows Task Scheduler (folder `Alverri`). Remove your reminders in the app before deleting the Alverri folder.
- Web lessons are matched by words, so some miss. Remove those that do.
- The graph and table tools handle `<=` limits only.
- Scanned PDFs without selectable text cannot be read.

## Optional local AI
Lessons and quiz questions can use [Ollama](https://ollama.com) on your own machine. Set the provider in `config/models.toml`.

## Develop
Needs Node.js 18+ as well. `py -m pip install -r backend/requirements.txt`, then `npm install` in `frontend/`, then `.\run-dev.cmd` (backend on 8000, screens on http://127.0.0.1:5173).

- `backend/app/<module>/`: one folder per feature. Modules talk through their service functions, not each other's tables.
- `frontend/src/features/<feature>/`: the screens; shared parts are in `frontend/src/components/`.
- `config/`: settings (limits, sites, prompts, models). `.env` holds local secrets and overrides (see `.env.example`); never commit it.
