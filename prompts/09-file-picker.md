# File picker popup
Read: AGENTS.md, PROGRESS.md, docs/design.md
## Task
- Remove the long "Indexed files by folder" list from the Knowledge tree page. Keep one row per folder: path, file count, Reindex.
- "Choose a file" opens a large popup (about 80% of the window): folders in a left column, files on the right.
- Search box (focused on open), type chips (PDF, DOCX, MD, TXT), sort by name or folder.
- Show file name large and relative path small. Allow selecting several files and linking them to one topic.
- Esc closes, keyboard works, long lists stay smooth.
- Fix the broken separator character between file name and type (shows as a replacement symbol).
## Accept when
- I can find one file among 80 by typing part of its name and link it.
- Tests and build pass. No file in my folders changes.
