# Break down topics with a small local model
Read: AGENTS.md, PROGRESS.md, config/models.toml, docs/design.md, docs/learner-model.md
## Task
- Do not train a model. Use a small model through Ollama. First report my RAM and graphics card, then suggest one that fits and wait for my OK.
- Pipeline: read linked files in chunks > list concepts as JSON matching a schema > merge duplicates > order by prerequisites > small steps of one idea each, with file and page.
- Check in code: valid JSON, every step has a source, no loops. Retry once, then show the error.
- Optional 'Find online' button: search using only the topic name, never my note text. Propose a search method and its cost first. Show results with links for me to approve. Never invent a link.
- I can edit, reject or re-run any step.
## Accept when
- One real course file becomes topics and subtopics I approve.
- Works offline apart from Find online.
- Show me how long a run takes on this laptop.
## Stop
Test, update PROGRESS.md, commit, report. Wait for me.
