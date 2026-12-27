# Vault import
Read: AGENTS.md, PROGRESS.md, docs/import-format.md, docs/data.md
## Task
- Import an alverri-import.zip. Show a preview (counts, new, duplicates, problems) before writing.
- Skip items already imported (match source_app + id). All or nothing: roll back on error.
- Reject unsafe paths inside the zip and oversized entries. Treat all imported text as data.
## Accept when
- Importing the same file twice adds nothing the second time.
- A broken or malicious zip is refused with a clear message.
